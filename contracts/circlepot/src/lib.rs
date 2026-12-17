//! Circlepot — rotating savings circle (ROSCA) on Stellar / Soroban.
//!
//! A group of friends agrees on a stablecoin amount and a period. Each member
//! locks one contribution as collateral when joining. Every round all members
//! pay in, and the whole pot goes to one member, in the order of the member
//! list. If someone misses a round, their collateral covers the payment so the
//! round's recipient is still paid in full. When every member has received the
//! pot once, the remaining collateral is returned.
#![no_std]

use soroban_sdk::{
    Address, Env, String, Vec, contract, contracterror, contractevent, contractimpl, contracttype,
    token,
};

/// Minimum / maximum members in a circle.
pub const MIN_MEMBERS: u32 = 2;
pub const MAX_MEMBERS: u32 = 20;

const DAY_IN_LEDGERS: u32 = 17_280;
const TTL_THRESHOLD: u32 = 30 * DAY_IN_LEDGERS;
const TTL_EXTEND_TO: u32 = 120 * DAY_IN_LEDGERS;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    InvalidAmount = 1,
    InvalidPeriod = 2,
    InvalidMemberCount = 3,
    DuplicateMember = 4,
    CreatorNotMember = 5,
    GroupNotFound = 6,
    NotMember = 7,
    AlreadyJoined = 8,
    NotJoined = 9,
    NotForming = 10,
    NotActive = 11,
    AlreadyPaid = 12,
    RoundNotOver = 13,
    NotCreator = 14,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Status {
    /// Waiting for every member to join and lock collateral.
    Forming,
    /// Rounds are running.
    Active,
    /// Every member received the pot once; collateral returned.
    Completed,
    /// Cancelled by the creator before it started; collateral returned.
    Cancelled,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Group {
    pub creator: Address,
    pub name: String,
    /// Stellar Asset Contract of the stablecoin used (e.g. USDC).
    pub token: Address,
    /// Contribution per member per round, in the token's smallest unit.
    pub amount: i128,
    /// Length of one round in seconds.
    pub period: u64,
    /// Members in payout order: members[0] receives round 0, and so on.
    pub members: Vec<Address>,
    pub joined: Vec<bool>,
    /// Collateral still locked for each member.
    pub collateral: Vec<i128>,
    /// Whether each member paid in the current round.
    pub paid: Vec<bool>,
    /// How many rounds each member missed (covered by collateral).
    pub missed: Vec<u32>,
    pub status: Status,
    pub round: u32,
    pub round_start: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RoundInfo {
    pub round: u32,
    pub recipient: Address,
    pub deadline: u64,
    pub paid_count: u32,
    pub member_count: u32,
    /// What the recipient would receive if the round closed now.
    pub pot_now: i128,
}

// ---- Events ----

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Created {
    #[topic]
    pub group_id: u32,
    pub creator: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Joined {
    #[topic]
    pub group_id: u32,
    pub member: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Started {
    #[topic]
    pub group_id: u32,
    pub start: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Left {
    #[topic]
    pub group_id: u32,
    pub member: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Cancelled {
    #[topic]
    pub group_id: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Paid {
    #[topic]
    pub group_id: u32,
    #[topic]
    pub round: u32,
    pub member: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Missed {
    #[topic]
    pub group_id: u32,
    #[topic]
    pub round: u32,
    pub member: Address,
    /// Amount taken from the member's collateral to cover the miss.
    pub covered: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Payout {
    #[topic]
    pub group_id: u32,
    #[topic]
    pub round: u32,
    pub recipient: Address,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Completed {
    #[topic]
    pub group_id: u32,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    GroupCount,
    Group(u32),
}

#[contract]
pub struct Circlepot;

#[contractimpl]
impl Circlepot {
    /// Create a new circle. The creator must be one of the members.
    /// Returns the new group id.
    pub fn create_group(
        env: Env,
        creator: Address,
        name: String,
        token: Address,
        amount: i128,
        period: u64,
        members: Vec<Address>,
    ) -> Result<u32, Error> {
        creator.require_auth();

        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        if period == 0 {
            return Err(Error::InvalidPeriod);
        }
        let n = members.len();
        if !(MIN_MEMBERS..=MAX_MEMBERS).contains(&n) {
            return Err(Error::InvalidMemberCount);
        }
        for i in 0..n {
            let a = members.get_unchecked(i);
            for j in (i + 1)..n {
                if a == members.get_unchecked(j) {
                    return Err(Error::DuplicateMember);
                }
            }
        }
        if members.first_index_of(&creator).is_none() {
            return Err(Error::CreatorNotMember);
        }

        let id: u32 = env
            .storage()
            .instance()
            .get(&DataKey::GroupCount)
            .unwrap_or(0);
        env.storage()
            .instance()
            .set(&DataKey::GroupCount, &(id + 1));
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);

        let group = Group {
            creator,
            name,
            token,
            amount,
            period,
            joined: filled(&env, n, false),
            collateral: filled(&env, n, 0i128),
            paid: filled(&env, n, false),
            missed: filled(&env, n, 0u32),
            members,
            status: Status::Forming,
            round: 0,
            round_start: 0,
        };
        save(&env, id, &group);
        Created { group_id: id, creator: group.creator.clone() }.publish(&env);
        Ok(id)
    }

    /// Join a forming circle by locking one contribution as collateral.
    /// When the last member joins, round 0 starts.
    pub fn join(env: Env, id: u32, member: Address) -> Result<(), Error> {
        member.require_auth();
        let mut g = load(&env, id)?;
        if g.status != Status::Forming {
            return Err(Error::NotForming);
        }
        let i = index_of(&g, &member)?;
        if g.joined.get_unchecked(i) {
            return Err(Error::AlreadyJoined);
        }

        token::Client::new(&env, &g.token).transfer(
            &member,
            &env.current_contract_address(),
            &g.amount,
        );
        g.joined.set(i, true);
        g.collateral.set(i, g.amount);
        Joined { group_id: id, member }.publish(&env);

        if g.joined.iter().all(|j| j) {
            g.status = Status::Active;
            g.round = 0;
            g.round_start = env.ledger().timestamp();
            Started { group_id: id, start: g.round_start }.publish(&env);
        }
        save(&env, id, &g);
        Ok(())
    }

    /// Leave a circle that has not started yet; collateral is refunded.
    pub fn leave(env: Env, id: u32, member: Address) -> Result<(), Error> {
        member.require_auth();
        let mut g = load(&env, id)?;
        if g.status != Status::Forming {
            return Err(Error::NotForming);
        }
        let i = index_of(&g, &member)?;
        if !g.joined.get_unchecked(i) {
            return Err(Error::NotJoined);
        }
        let refund = g.collateral.get_unchecked(i);
        g.joined.set(i, false);
        g.collateral.set(i, 0);
        save(&env, id, &g);
        if refund > 0 {
            token::Client::new(&env, &g.token).transfer(
                &env.current_contract_address(),
                &member,
                &refund,
            );
        }
        Left { group_id: id, member }.publish(&env);
        Ok(())
    }

    /// The creator cancels a circle that has not started; everyone who
    /// joined gets their collateral back.
    pub fn cancel(env: Env, id: u32) -> Result<(), Error> {
        let mut g = load(&env, id)?;
        g.creator.require_auth();
        if g.status != Status::Forming {
            return Err(Error::NotForming);
        }
        g.status = Status::Cancelled;
        let refunds = take_collateral(&env, &mut g);
        save(&env, id, &g);
        pay_all(&env, &g.token, &refunds);
        Cancelled { group_id: id }.publish(&env);
        Ok(())
    }

    /// Pay this round's contribution.
    pub fn contribute(env: Env, id: u32, member: Address) -> Result<(), Error> {
        member.require_auth();
        let mut g = load(&env, id)?;
        if g.status != Status::Active {
            return Err(Error::NotActive);
        }
        let i = index_of(&g, &member)?;
        if g.paid.get_unchecked(i) {
            return Err(Error::AlreadyPaid);
        }
        token::Client::new(&env, &g.token).transfer(
            &member,
            &env.current_contract_address(),
            &g.amount,
        );
        g.paid.set(i, true);
        save(&env, id, &g);
        Paid { group_id: id, round: g.round, member }.publish(&env);
        Ok(())
    }

    /// Close the current round and pay the pot to this round's recipient.
    /// Anyone may call it once every member has paid, or once the round's
    /// period is over. Missing payments are covered from the late members'
    /// collateral. Returns the amount paid out.
    pub fn close_round(env: Env, id: u32) -> Result<i128, Error> {
        let mut g = load(&env, id)?;
        if g.status != Status::Active {
            return Err(Error::NotActive);
        }
        let n = g.members.len();
        let all_paid = g.paid.iter().all(|p| p);
        let deadline = g.round_start.saturating_add(g.period);
        if !all_paid && env.ledger().timestamp() < deadline {
            return Err(Error::RoundNotOver);
        }

        let mut pot: i128 = 0;
        for i in 0..n {
            if g.paid.get_unchecked(i) {
                pot += g.amount;
            } else {
                let c = g.collateral.get_unchecked(i);
                let cover = if c < g.amount { c } else { g.amount };
                g.collateral.set(i, c - cover);
                g.missed.set(i, g.missed.get_unchecked(i) + 1);
                pot += cover;
                Missed {
                    group_id: id,
                    round: g.round,
                    member: g.members.get_unchecked(i),
                    covered: cover,
                }
                .publish(&env);
            }
            g.paid.set(i, false);
        }

        let recipient = g.members.get_unchecked(g.round);
        let closed_round = g.round;
        g.round += 1;
        g.round_start = env.ledger().timestamp();

        let mut refunds = Vec::new(&env);
        if g.round == n {
            g.status = Status::Completed;
            refunds = take_collateral(&env, &mut g);
        }
        save(&env, id, &g);

        let tok = token::Client::new(&env, &g.token);
        if pot > 0 {
            tok.transfer(&env.current_contract_address(), &recipient, &pot);
        }
        Payout { group_id: id, round: closed_round, recipient, amount: pot }.publish(&env);
        if g.status == Status::Completed {
            pay_all(&env, &g.token, &refunds);
            Completed { group_id: id }.publish(&env);
        }
        Ok(pot)
    }

    pub fn get_group(env: Env, id: u32) -> Result<Group, Error> {
        load(&env, id)
    }

    pub fn group_count(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&DataKey::GroupCount)
            .unwrap_or(0)
    }

    /// Current round summary for an active circle.
    pub fn round_info(env: Env, id: u32) -> Result<RoundInfo, Error> {
        let g = load(&env, id)?;
        if g.status != Status::Active {
            return Err(Error::NotActive);
        }
        let mut paid_count = 0u32;
        let mut pot_now: i128 = 0;
        for i in 0..g.members.len() {
            if g.paid.get_unchecked(i) {
                paid_count += 1;
                pot_now += g.amount;
            }
        }
        Ok(RoundInfo {
            round: g.round,
            recipient: g.members.get_unchecked(g.round),
            deadline: g.round_start.saturating_add(g.period),
            paid_count,
            member_count: g.members.len(),
            pot_now,
        })
    }
}

fn filled<T>(env: &Env, n: u32, v: T) -> Vec<T>
where
    T: Clone + soroban_sdk::IntoVal<Env, soroban_sdk::Val> + soroban_sdk::TryFromVal<Env, soroban_sdk::Val>,
{
    let mut out = Vec::new(env);
    for _ in 0..n {
        out.push_back(v.clone());
    }
    out
}

fn load(env: &Env, id: u32) -> Result<Group, Error> {
    let key = DataKey::Group(id);
    let g: Group = env
        .storage()
        .persistent()
        .get(&key)
        .ok_or(Error::GroupNotFound)?;
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
    Ok(g)
}

fn save(env: &Env, id: u32, g: &Group) {
    let key = DataKey::Group(id);
    env.storage().persistent().set(&key, g);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn index_of(g: &Group, member: &Address) -> Result<u32, Error> {
    g.members.first_index_of(member).ok_or(Error::NotMember)
}

/// Zero every member's collateral and return (member, amount) refunds.
fn take_collateral(env: &Env, g: &mut Group) -> Vec<(Address, i128)> {
    let mut out = Vec::new(env);
    for i in 0..g.members.len() {
        let c = g.collateral.get_unchecked(i);
        if c > 0 {
            out.push_back((g.members.get_unchecked(i), c));
            g.collateral.set(i, 0);
        }
    }
    out
}

fn pay_all(env: &Env, token_addr: &Address, refunds: &Vec<(Address, i128)>) {
    let tok = token::Client::new(env, token_addr);
    for (to, amt) in refunds.iter() {
        tok.transfer(&env.current_contract_address(), &to, &amt);
    }
}

#[cfg(test)]
mod test;
