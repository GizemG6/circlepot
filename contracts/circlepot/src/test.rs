#![cfg(test)]
extern crate std;

use super::*;
use soroban_sdk::{
    Address, Env, String, Vec,
    testutils::{Address as _, Ledger},
    token::{StellarAssetClient, TokenClient},
    vec,
};

const AMOUNT: i128 = 100_0000000; // 100 units with 7 decimals
const PERIOD: u64 = 7 * 24 * 60 * 60; // one week
const START_BALANCE: i128 = 1_000_0000000;

struct Setup<'a> {
    env: Env,
    client: CirclepotClient<'a>,
    token: TokenClient<'a>,
    members: Vec<Address>,
}

fn setup(n: u32) -> Setup<'static> {
    let env = Env::default();
    env.mock_all_auths();

    let issuer = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(issuer);
    let token_addr = sac.address();
    let minter = StellarAssetClient::new(&env, &token_addr);

    let mut members = Vec::new(&env);
    for _ in 0..n {
        let m = Address::generate(&env);
        minter.mint(&m, &START_BALANCE);
        members.push_back(m);
    }

    let contract_id = env.register(Circlepot, ());
    let client = CirclepotClient::new(&env, &contract_id);
    let token = TokenClient::new(&env, &token_addr);
    Setup { env, client, token, members }
}

fn create(s: &Setup) -> u32 {
    s.client.create_group(
        &s.members.get(0).unwrap(),
        &String::from_str(&s.env, "Family"),
        &s.token.address,
        &AMOUNT,
        &PERIOD,
        &s.members,
    )
}

fn join_all(s: &Setup, id: u32) {
    for m in s.members.iter() {
        s.client.join(&id, &m);
    }
}

fn advance(env: &Env, secs: u64) {
    env.ledger().with_mut(|l| l.timestamp += secs);
}

#[test]
fn full_cycle_everyone_pays() {
    let s = setup(3);
    let id = create(&s);
    assert_eq!(s.client.get_group(&id).status, Status::Forming);

    join_all(&s, id);
    let g = s.client.get_group(&id);
    assert_eq!(g.status, Status::Active);
    assert_eq!(s.token.balance(&s.client.address), 3 * AMOUNT);

    for round in 0..3u32 {
        for m in s.members.iter() {
            s.client.contribute(&id, &m);
        }
        let info = s.client.round_info(&id);
        assert_eq!(info.round, round);
        assert_eq!(info.paid_count, 3);
        assert_eq!(info.recipient, s.members.get(round).unwrap());

        let paid = s.client.close_round(&id);
        assert_eq!(paid, 3 * AMOUNT);
    }

    let g = s.client.get_group(&id);
    assert_eq!(g.status, Status::Completed);
    // Everyone paid 3 rounds, received the pot once, got collateral back.
    for m in s.members.iter() {
        assert_eq!(s.token.balance(&m), START_BALANCE);
    }
    assert_eq!(s.token.balance(&s.client.address), 0);
}

#[test]
fn cannot_close_early_when_someone_has_not_paid() {
    let s = setup(3);
    let id = create(&s);
    join_all(&s, id);
    s.client.contribute(&id, &s.members.get(0).unwrap());
    s.client.contribute(&id, &s.members.get(1).unwrap());

    assert_eq!(s.client.try_close_round(&id), Err(Ok(Error::RoundNotOver)));
    advance(&s.env, PERIOD - 1);
    assert_eq!(s.client.try_close_round(&id), Err(Ok(Error::RoundNotOver)));
}

#[test]
fn missed_payment_is_covered_by_collateral() {
    let s = setup(3);
    let id = create(&s);
    join_all(&s, id);
    let (a, b, c) = (
        s.members.get(0).unwrap(),
        s.members.get(1).unwrap(),
        s.members.get(2).unwrap(),
    );

    // Round 0: c does not pay. a is the recipient.
    s.client.contribute(&id, &a);
    s.client.contribute(&id, &b);
    advance(&s.env, PERIOD);
    let pot = s.client.close_round(&id);
    assert_eq!(pot, 3 * AMOUNT, "recipient still gets a full pot");

    let g = s.client.get_group(&id);
    assert_eq!(g.collateral.get(2).unwrap(), 0);
    assert_eq!(g.missed.get(2).unwrap(), 1);
    assert_eq!(g.missed.get(0).unwrap(), 0);

    // Rounds 1 and 2: everyone pays.
    for _ in 0..2 {
        for m in s.members.iter() {
            s.client.contribute(&id, &m);
        }
        s.client.close_round(&id);
    }
    assert_eq!(s.client.get_group(&id).status, Status::Completed);

    // a and b break even; c lost the collateral that covered the miss
    // but also skipped that payment, so c breaks even too.
    assert_eq!(s.token.balance(&a), START_BALANCE);
    assert_eq!(s.token.balance(&b), START_BALANCE);
    assert_eq!(s.token.balance(&c), START_BALANCE);
    assert_eq!(s.token.balance(&s.client.address), 0);
}

#[test]
fn second_miss_without_collateral_shrinks_pot() {
    let s = setup(3);
    let id = create(&s);
    join_all(&s, id);
    let (a, b) = (s.members.get(0).unwrap(), s.members.get(1).unwrap());

    let mut pots = std::vec::Vec::new();
    for _ in 0..2 {
        s.client.contribute(&id, &a);
        s.client.contribute(&id, &b);
        advance(&s.env, PERIOD);
        pots.push(s.client.close_round(&id));
    }
    // First miss is covered by collateral, the second one is not.
    assert_eq!(pots, [3 * AMOUNT, 2 * AMOUNT]);
    let g = s.client.get_group(&id);
    assert_eq!(g.missed.get(2).unwrap(), 2);
    assert_eq!(g.collateral.get(2).unwrap(), 0);
}

#[test]
fn double_payment_and_outsiders_are_rejected() {
    let s = setup(2);
    let id = create(&s);
    join_all(&s, id);
    let a = s.members.get(0).unwrap();
    s.client.contribute(&id, &a);
    assert_eq!(s.client.try_contribute(&id, &a), Err(Ok(Error::AlreadyPaid)));

    let outsider = Address::generate(&s.env);
    assert_eq!(
        s.client.try_contribute(&id, &outsider),
        Err(Ok(Error::NotMember))
    );
}

#[test]
fn cannot_contribute_before_everyone_joins() {
    let s = setup(3);
    let id = create(&s);
    let a = s.members.get(0).unwrap();
    s.client.join(&id, &a);
    assert_eq!(s.client.try_contribute(&id, &a), Err(Ok(Error::NotActive)));
    assert_eq!(s.client.try_join(&id, &a), Err(Ok(Error::AlreadyJoined)));
}

#[test]
fn leave_and_cancel_refund_collateral() {
    let s = setup(3);
    let id = create(&s);
    let (a, b) = (s.members.get(0).unwrap(), s.members.get(1).unwrap());
    s.client.join(&id, &a);
    s.client.join(&id, &b);

    s.client.leave(&id, &b);
    assert_eq!(s.token.balance(&b), START_BALANCE);
    assert_eq!(s.client.try_leave(&id, &b), Err(Ok(Error::NotJoined)));

    s.client.cancel(&id);
    assert_eq!(s.token.balance(&a), START_BALANCE);
    assert_eq!(s.client.get_group(&id).status, Status::Cancelled);
    assert_eq!(s.client.try_join(&id, &b), Err(Ok(Error::NotForming)));
}

#[test]
fn invalid_groups_are_rejected() {
    let s = setup(3);
    let a = s.members.get(0).unwrap();
    let name = String::from_str(&s.env, "x");

    assert_eq!(
        s.client
            .try_create_group(&a, &name, &s.token.address, &0, &PERIOD, &s.members),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(
        s.client
            .try_create_group(&a, &name, &s.token.address, &AMOUNT, &0, &s.members),
        Err(Ok(Error::InvalidPeriod))
    );
    assert_eq!(
        s.client.try_create_group(
            &a, &name, &s.token.address, &AMOUNT, &PERIOD,
            &vec![&s.env, a.clone()]
        ),
        Err(Ok(Error::InvalidMemberCount))
    );
    assert_eq!(
        s.client.try_create_group(
            &a, &name, &s.token.address, &AMOUNT, &PERIOD,
            &vec![&s.env, a.clone(), a.clone()]
        ),
        Err(Ok(Error::DuplicateMember))
    );
    let outsider = Address::generate(&s.env);
    assert_eq!(
        s.client.try_create_group(
            &outsider, &name, &s.token.address, &AMOUNT, &PERIOD, &s.members
        ),
        Err(Ok(Error::CreatorNotMember))
    );
    assert_eq!(s.client.try_get_group(&99), Err(Ok(Error::GroupNotFound)));
}
