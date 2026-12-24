#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Env, Symbol};

const COUNTER: Symbol = symbol_short!("COUNTER");

#[contract]
pub struct SampleContract;

#[contractimpl]
impl SampleContract {
    /// Increment the persisted counter by 1 and return the updated value.
    pub fn increment(env: Env) -> u32 {
        let count: u32 = env.storage().instance().get(&COUNTER).unwrap_or(0);
        let next = count.saturating_add(1);
        env.storage().instance().set(&COUNTER, &next);
        next
    }

    /// Read and return the current counter value (0 if unset).
    pub fn get_count(env: Env) -> u32 {
        env.storage().instance().get(&COUNTER).unwrap_or(0)
    }

    /// Compute the nth Fibonacci number iteratively (CPU-bound workload).
    pub fn compute_fibonacci(n: u32) -> u64 {
        if n == 0 {
            return 0;
        }
        if n == 1 {
            return 1;
        }
        let mut prev: u64 = 0;
        let mut curr: u64 = 1;
        for _ in 2..=n {
            let next = prev.saturating_add(curr);
            prev = curr;
            curr = next;
        }
        curr
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::Env;

    #[test]
    fn increment_and_get_count_work() {
        let env = Env::default();
        let contract_id = env.register(SampleContract, ());
        let client = SampleContractClient::new(&env, &contract_id);

        assert_eq!(client.get_count(), 0);
        assert_eq!(client.increment(), 1);
        assert_eq!(client.increment(), 2);
        assert_eq!(client.get_count(), 2);
    }

    #[test]
    fn compute_fibonacci_values() {
        let env = Env::default();
        let contract_id = env.register(SampleContract, ());
        let client = SampleContractClient::new(&env, &contract_id);

        assert_eq!(client.compute_fibonacci(&0), 0);
        assert_eq!(client.compute_fibonacci(&1), 1);
        assert_eq!(client.compute_fibonacci(&10), 55);
        assert_eq!(client.compute_fibonacci(&20), 6765);
    }
}
