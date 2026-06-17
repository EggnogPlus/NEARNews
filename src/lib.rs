use std::cmp::{min};
use near_sdk::store::LookupMap;
use near_sdk::json_types::{U128, U64};
use near_sdk::{env, near, near_bindgen, AccountId, BorshStorageKey, NearToken, PanicOnDefault, ext_contract, PromiseResult, PromiseOrValue};
use near_sdk::borsh::object_length;
//region Test commands
/*

# Create Contract
near contract call-function as-transaction nearnews.obarclay.testnet new \
  json-args '{"admin": "obarclay.testnet", "expiration": "600000", "nnt_contract_id": "nnftoken.obarclay.testnet", "nnt_stake_amount": "10"}' \
  prepaid-gas '100.0 Tgas' \
  attached-deposit '0 NEAR' \
  sign-as obarclay.testnet \
  network-config testnet \
  sign-with-keychain \
  send

# New Create Story
near contract call-function as-transaction nnftoken.obarclay.testnet ft_transfer_call \
  json-args '{
    "receiver_id": "nearnews.obarclay.testnet",
    "amount": "10000000",
    "msg": "create_story:Breaking test story!|https://link.com"
  }' \
  prepaid-gas '100.0 Tgas' \
  attached-deposit '1 yoctoNEAR' \
  sign-as obarclay.testnet \
  network-config testnet \
  sign-with-keychain \
  send

# New Create Update
near contract call-function as-transaction nnftoken.obarclay.testnet ft_transfer_call \
  json-args '{
    "receiver_id": "nearnews.obarclay.testnet",
    "amount": "10000000",
    "msg": "create_update:0|My update description|https://example.com/update.png"
  }' \
  prepaid-gas '100.0 Tgas' \
  attached-deposit '1 yoctoNEAR' \
  sign-as obarclay.testnet \
  network-config testnet \
  sign-with-keychain \
  send

 # Upvote Story
 near contract call-function as-transaction nearnews.obarclay.testnet vote_story \
  json-args '{"story_id": 0, "vote_true": true}' \
  prepaid-gas '100.0 Tgas' \
  attached-deposit '0 NEAR' \
  sign-as obarclay.testnet \
  network-config testnet \
  sign-with-keychain \
  send

  # Upvote Update
 near contract call-function as-transaction nearnews.obarclay.testnet vote_update \
  json-args '{"story_id": 0, "update_index": 0, "vote_true": true}' \
  prepaid-gas '100.0 Tgas' \
  attached-deposit '0 NEAR' \
  sign-as obarclay.testnet \
  network-config testnet \
  sign-with-keychain \
  send

# JJE (Story)
near contract call-function as-transaction nearnews.obarclay.testnet jje_story \
  json-args '{"story_id": 0}' \
  prepaid-gas '100.0 Tgas' \
  attached-deposit '0 NEAR' \
  sign-as obarclay.testnet \
  network-config testnet \
  sign-with-keychain \
  send

# JJE (Update)
near contract call-function as-transaction nearnews.obarclay.testnet jje_update \
  json-args '{"story_id": 0, "update_index": 0}' \
  prepaid-gas '100.0 Tgas' \
  attached-deposit '0 NEAR' \
  sign-as obarclay.testnet \
  network-config testnet \
  sign-with-keychain \
  send

# Set Gas
near contract call-function as-transaction nearnews.obarclay.testnet set_stake_amount \
  json-args '{"new_stake": "100"}' \
  prepaid-gas '30.0 Tgas' \
  attached-deposit '0 NEAR' \
  sign-as obarclay.testnet \
  network-config testnet \
  sign-with-keychain \
  send


# Re-deploy contract
cargo near build
near deploy nearnews.obarclay.testnet target/near/NEARNews.wasm


# See transactions
https://testnet.nearblocks.io/txns/<Transaction ID>


#See Story
near contract call-function as-read-only nearnews.obarclay.testnet get_story json-args '{"story_id": 0}' network-config testnet


# Nuclear
# 1. Delete the contract account, sending remaining NEAR back to your main account
near account delete-account nearnews.obarclay.testnet \
  beneficiary obarclay.testnet \
  network-config testnet \
  sign-with-keychain \
  send

# 2. Re-create the sub-account (give it enough NEAR for storage)
near account create-account fund-myself nearnews.obarclay.testnet '5 NEAR' \
  autogenerate-new-keypair \
  save-to-keychain \
  sign-as obarclay.testnet \
  network-config testnet \
  sign-with-keychain \
  send

# 3. Deploy your freshly built wasm
cargo near build
near deploy nearnews.obarclay.testnet target/near/NEARNews.wasm

 */
//endregion


// region ext_contract
/// Token: NNT - "NEARNews Token"
/// Account: nnftoken.obarclay.testnet
#[ext_contract(ext_ft)]
trait NNFToken {
    fn ft_transfer(
        &mut self,
        receiver_id: AccountId,
        amount: U128,
    );
}

#[ext_contract(ext_self)]
trait SelfCallbacks {
    fn ft_story_transfer_callback(&mut self, story_id: u64, original_status: PostStatus, original_rep: u64);
    fn ft_update_transfer_callback(&mut self, story_id: u64, update_index: usize, original_status: PostStatus, original_rep: u64);
}
//endregion
//region StorageKey, PostStatus
#[near(serializers = [borsh])]
#[derive(BorshStorageKey)]
pub enum StorageKey {
    Stories,
    Reputation,
    Balance,
    UserStoryVotes,
    UserUpdateVotes,
}

#[near(serializers = [borsh, json])]
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum PostStatus {
    Pending,
    Accepted,
    Rejected,
}
//endregion
//region StoryUpdate
#[near(serializers = [json, borsh])]
#[derive(Clone)]
pub struct StoryUpdate {
    pub user_id: AccountId,
    pub created_at: U64,
    pub status: PostStatus,
    pub update_description: String,
    pub file_link: String,
    pub upvotes: U64,
    pub downvotes: U64,
}

impl StoryUpdate {
    /// Returns true if the story update's interactive window is still open IN TERMS OF ACTUAL TIME
    pub fn is_active(&self, expiration_ms: u64) -> bool {
        let current_time = env::block_timestamp_ms();
        let expiration_time = self.created_at.0 + expiration_ms;
        current_time <= expiration_time
    }
}
//endregion
//region Story
#[near(serializers = [json, borsh])]
#[derive(Clone)]
pub struct Story {
    pub story_id: u64,
    pub updates: Vec<StoryUpdate>,

    pub user_id: AccountId,
    pub created_at: U64,
    pub status: PostStatus,
    pub story_description: String,
    pub file_link: String,
    pub upvotes: U64,
    pub downvotes: U64,
}

impl Story {
    /// Returns true if the story's interactive window is still open IN TERMS OF ACTUAL TIME
    pub fn is_active(&self, expiration_ms: u64) -> bool {
        let current_time = env::block_timestamp_ms();
        let expiration_time = self.created_at.0 + expiration_ms;
        current_time <= expiration_time
    }

    /// Enforces that an action can only happen while the story is open
    pub fn assert_active(&self, expiration_ms: u64) {
        assert!(
            self.is_active(expiration_ms),
            "This timeline has expired! Interactive window is closed."
        );
    }

    pub fn assert_rejected(&self) -> bool {
        self.status == PostStatus::Rejected
    }
}
//endregion

#[near(contract_state)]
#[derive(PanicOnDefault)]
pub struct NEARNewsContract {
    pub admin: AccountId,
    pub next_story_id: u64,
    pub stories: LookupMap<u64, Story>,
    pub reputation: LookupMap<AccountId, U64>,
    pub balance: LookupMap<AccountId, U128>,
    pub expiration: U64,

    pub nnt_contract_id: AccountId,
    pub nnt_stake_amount: U128,

    pub user_story_votes: LookupMap<AccountId, Vec<u64>>,
    pub user_update_votes: LookupMap<AccountId, Vec<(u64, usize)>>,
}

#[near_bindgen]
impl NEARNewsContract {

    //region NN TOKEN
    /// NEP-141 callback implementation.
    pub fn ft_on_transfer(&mut self, sender_id: AccountId, amount: U128, msg: String, ) -> U128 {
        assert_eq!(env::predecessor_account_id(), self.nnt_contract_id, "Only the official token contract can call this.");
        assert!(amount.0 >= self.nnt_stake_amount.0, "Insufficient tokens attached for staking.");

        // story or update
        if msg.starts_with("create_story:") {
            // expected format: "create_story:description|file_link"
            let inner_msg = msg.strip_prefix("create_story:").unwrap();
            let parts: Vec<&str> = inner_msg.split('|').collect();
            assert_eq!(parts.len(), 2, "Invalid message formatting. Use 'create_story:desc|link'");

            let description = parts[0].to_string();
            let file_link = parts[1].to_string();

            // Call our internal logic (modified to track the explicit sender)
            self.create_story(sender_id, description, file_link);

        } else if msg.starts_with("create_update:") {
            // Expected format: "create_update:story_id|description|file_link"
            let inner_msg = msg.strip_prefix("create_update:").unwrap();
            let parts: Vec<&str> = inner_msg.split('|').collect();
            assert_eq!(parts.len(), 3, "Invalid message formatting. Use 'create_update:id|desc|link'");

            let story_id: u64 = parts[0].parse().expect("Invalid story ID integer.");
            let description = parts[1].to_string();
            let file_link = parts[2].to_string();

            self.create_update(sender_id, story_id, description, file_link);

        } else {
            env::panic_str("Unknown action type provided in the transfer message.");
        }

        // Return 0 to indicate all tokens were successfully processed and consumed by the contract
        U128(0)
    }

    fn to_token_amount(amount: u128) -> U128 {
        U128(amount * 10u128.pow(6))
    }

    //endregion

    //region CREATE
    fn create_story(&mut self, caller: AccountId, description: String, file_link: String) -> u64 {
        self.validate_caller(caller.clone());

        let story_id = self.next_story_id;
        let new_story = Story {
            story_id,
            user_id: caller,
            status: PostStatus::Pending,
            story_description: description,
            file_link,
            upvotes: U64(0),
            downvotes: U64(0),
            created_at: U64::from(env::block_timestamp_ms()),
            updates: Vec::new(),
        };

        self.stories.insert(story_id, new_story);
        self.next_story_id += 1;

        story_id
    }
    fn create_update(&mut self, caller: AccountId, story_id: u64, update_description: String, file_link: String) {
        self.validate_caller(caller.clone());

        let story = self.stories.get_mut(&story_id)
            .expect("Story layout target not found matching that ID");

        assert!(!story.assert_rejected(), "Story is deemed False. Cannot Update it");

        let new_update = StoryUpdate {
            user_id: caller,
            created_at: U64::from(env::block_timestamp_ms()),
            status: PostStatus::Pending,
            update_description,
            file_link,
            upvotes: U64(0),
            downvotes: U64(0),
        };

        story.updates.push(new_update);
    }

    #[init]
    pub fn new(admin: AccountId, expiration: U64, nnt_contract_id: AccountId, nnt_stake_amount: U128) -> Self {
        Self {
            admin,
            next_story_id: 0,
            stories: LookupMap::new(StorageKey::Stories),
            reputation: LookupMap::new(StorageKey::Reputation),
            balance: LookupMap::new(StorageKey::Balance),
            expiration,
            nnt_contract_id,
            nnt_stake_amount: Self::to_token_amount(u128::from(nnt_stake_amount)), // takes in human value then converts to yocto
            user_story_votes: LookupMap::new(StorageKey::UserStoryVotes),
            user_update_votes: LookupMap::new(StorageKey::UserUpdateVotes),
        }
    }

    //endregion

    //region VALIDATION

    /// ...also returns rep.
    fn validate_user(&mut self) -> U64 {
        let caller = env::predecessor_account_id();
        self.validate_caller(caller)
    }

    /// ...also returns rep.
    fn validate_caller(&mut self, caller: AccountId) -> U64 {
        if let Some(score) = self.reputation.get(&caller) {
            *score
        } else {
            let base_score = U64(10);
            self.reputation.insert(caller, base_score);
            base_score
        }
    }

    fn validate_admin(&self) {
        assert_eq!(
            env::predecessor_account_id(),
            self.admin,
            "You must be admin to perform this action."
        );
    }
    //endregion

    //region VOTE
    pub fn vote_story(&mut self, story_id: u64, vote_true: bool) {
        let caller = env::predecessor_account_id();
        let reputation = self.validate_user();

        let mut voted_stories = self.user_story_votes.get(&caller).cloned().unwrap_or_default();
        assert!(
            !voted_stories.contains(&story_id),
            "You have already voted on this story!"
        );

        let story = self.stories.get_mut(&story_id)
            .expect("Story target not found matching that ID");

        // self.assert_story_active(&story);
        story.assert_active(self.expiration.0);

        if vote_true {
            story.upvotes.0 += reputation.0;
        } else {
            story.downvotes.0 += reputation.0;
        }

        voted_stories.push(story_id); // Make change
        self.user_story_votes.insert(caller, voted_stories); // Apply change to chain
    }

    pub fn vote_update(&mut self, story_id: u64, update_index: usize, vote_true: bool) {
        let caller = env::predecessor_account_id();
        let reputation = self.validate_user();

        let story = self.stories.get_mut(&story_id)
            .expect("Story target not found");

        let mut voted_updates = self.user_update_votes.get(&caller).cloned().unwrap_or_default();
        assert!(
            !voted_updates.contains(&(story_id, update_index)),
            "You have already voted on this update!"
        );

        // self.assert_story_active(&story);
        story.assert_active(self.expiration.0);

        let update = story.updates.get_mut(update_index)
            .expect("Update index out of bounds");

        if vote_true {
            update.upvotes.0 += reputation.0;
        } else {
            update.downvotes.0 += reputation.0;
        }

        voted_updates.push((story_id, update_index));
        self.user_update_votes.insert(caller, voted_updates);
    }
    //endregion

    //region GET
    pub fn get_story(&self, story_id: u64) -> Option<Story> {
        self.stories.get(&story_id).cloned()
    }

    pub fn get_update(&self, story_id: u64, update_index: usize) -> StoryUpdate {
        let story = self.get_story(story_id).expect("Story does not exist");
        story.updates.get(update_index).expect("Update index out of bounds").clone()
    }

    /// Get the (max) 10 stories in increments of 10
    /// e.g. 0 = latest 0-9 stories, 1 = 10-19, 2 = 20-29 etc...
    pub fn get_latest_stories(&self, page_index: u8) -> Vec<Story> {
        let total = self.next_story_id;
        let page_size: u64 = 10;
        let offset = page_index as u64 * page_size;

        if offset >= total {
            return vec![];
        }

        let start = total - 1 - offset;
        let end = if start + 1 >= page_size { start + 1 - page_size } else { 0 };

        (end..=start)
            .rev()
            .filter_map(|id| self.stories.get(&id).cloned())
            .collect()
    }

    pub fn get_number_stories(&self) -> u64 {
        self.next_story_id
    }

    pub fn get_admin(&self) -> AccountId { self.admin.clone() }

    pub fn get_stake_amount(&self) -> u128 { self.nnt_stake_amount.0 }

    //endregion

    //region SET
    pub fn set_expiration_time(&mut self, new_time: U64) {
        self.validate_admin();
        self.expiration = new_time;
    }

    pub fn set_stake_amount(&mut self, new_stake: U128) {
        self.validate_admin();
        self.nnt_stake_amount = Self::to_token_amount(new_stake.0);
    }

    fn change_reputation(&mut self, user: AccountId, amount: u64, increase: bool) {
        let current = self.reputation.get(&user).map(|r| r.0).unwrap_or(0);
        if increase {
            self.reputation.insert(user, U64(current + amount));
        } else {
            self.reputation.insert(user, U64(current.saturating_sub(amount))); // can't have a rep. below 0
        }
    }

    //endregion

    //region JUDGE, JURY, EXECUTE.

    /// Judge, Jury, Execute Story.
    /// (Have to manually close a "finished" story as stateless timing...)
    pub fn jje_story(&mut self, story_id: u64) -> PromiseOrValue<()> {
        let (user_id, user_old_rep, total_reward, outcome) = {
            let story = self.stories.get_mut(&story_id).expect("Story target not found matching that ID");

            assert!(!story.is_active(self.expiration.0), "Cannot settle this story; voting is still open!");
            assert_eq!(story.status, PostStatus::Pending, "Cannot judge an already judged story!");

            let outcome = story.downvotes.0 > story.upvotes.0;
            let user = story.user_id.clone();
            let old_rep = self.reputation.get(&user).map(|r| r.0).unwrap_or(0);
            let stake = self.nnt_stake_amount.0;
            let reward = min(U128(stake + stake / 2), Self::to_token_amount(1000)); // max out at 1000 actual tokens

            story.status = if outcome { PostStatus::Rejected } else { PostStatus::Accepted };

            (user, old_rep, reward, outcome)
        };

        if outcome {
            // Rejected
            self.change_reputation(user_id, 5, false);
            PromiseOrValue::Value(())
        } else {
            // Accepted
            self.change_reputation(user_id.clone(), 10, true);

            let promise = ext_ft::ext(self.nnt_contract_id.clone())
                .with_static_gas(near_sdk::Gas::from_tgas(15))
                .with_attached_deposit(NearToken::from_yoctonear(1))
                .ft_transfer(user_id.clone(), total_reward)
                .then(
                    ext_self::ext(env::current_account_id())
                        .with_static_gas(near_sdk::Gas::from_tgas(5))
                        .ft_story_transfer_callback(story_id, PostStatus::Pending, user_old_rep)
                );
            PromiseOrValue::Promise(promise)
        }
    }

    /// Judge, Jury, Execute Story Update.
    /// (Have to manually close a "finished" story as stateless timing...)
    pub fn jje_update(&mut self, story_id: u64, update_index: usize) -> PromiseOrValue<()> {
        let (user_id, user_old_rep, total_reward, outcome) = {
            let story = self.stories.get_mut(&story_id).expect("Story target not found matching that ID");
            let update = story.updates.get_mut(update_index).expect("Update index not found inside this story timeline");

            assert!(!update.is_active(self.expiration.0), "Cannot settle this update; voting is still open!");
            assert_eq!(update.status, PostStatus::Pending, "Cannot judge an already judged update!");

            let outcome = update.downvotes.0 > update.upvotes.0;
            let user = update.user_id.clone();
            let old_rep = self.reputation.get(&user).map(|r| r.0).unwrap_or(0);
            let stake = self.nnt_stake_amount.0;
            let reward = min(U128(stake + stake / 2), Self::to_token_amount(1000)); // max out at 1000 actual tokens

            update.status = if outcome { PostStatus::Rejected } else { PostStatus::Accepted };

            (user, old_rep, reward, outcome)
        };

        if outcome {
            // Rejected
            self.change_reputation(user_id, 3, false);
            PromiseOrValue::Value(())
        } else {
            // Accepted
            self.change_reputation(user_id.clone(), 5, true);

            let promise = ext_ft::ext(self.nnt_contract_id.clone())
                .with_static_gas(near_sdk::Gas::from_tgas(15))
                .with_attached_deposit(NearToken::from_yoctonear(1))
                .ft_transfer(user_id.clone(), total_reward)
                .then(
                    ext_self::ext(env::current_account_id())
                        .with_static_gas(near_sdk::Gas::from_tgas(5))
                        .ft_update_transfer_callback(story_id, update_index, PostStatus::Pending, user_old_rep)
                );
            PromiseOrValue::Promise(promise)
        }
    }

    //endregion

    //region CALLBACK
    #[private]
    pub fn ft_story_transfer_callback(&mut self, story_id: u64, original_status: PostStatus, original_rep: u64) {
        match env::promise_result(0) {
            PromiseResult::Successful(_) => {
                env::log_str("SUCCESS: Token reward transfer completed successfully.");
            }
            PromiseResult::Failed => {
                let user_id = {
                    let story = self.stories.get_mut(&story_id).unwrap();
                    story.status = original_status;
                    story.user_id.clone()
                };
                self.reputation.insert(user_id, U64(original_rep));

                env::log_str("CRITICAL: Token reward transfer failed. Story status reverted.");
            }
        }
    }

    #[private]
    pub fn ft_update_transfer_callback(&mut self, story_id: u64, update_index: usize, original_status: PostStatus, original_rep: u64) {
        match env::promise_result(0) {
            PromiseResult::Successful(_) => {
                env::log_str("SUCCESS: Token reward transfer completed successfully.");
            }
            PromiseResult::Failed => {
                let user_id = {
                    let update = self.stories.get_mut(&story_id).unwrap().updates.get_mut(update_index).unwrap();
                    update.status = original_status;
                    update.user_id.clone()
                };
                self.reputation.insert(user_id, U64(original_rep));

                env::log_str("CRITICAL: Token reward transfer failed. Update status reverted.");
            }
        }
    }

    //endregion

    //region DEBUG COMMANDS ONLY
    pub fn delete_story(&mut self, story_id: u64) {
        // This permanently removes the story from blockchain storage
        let removed = self.stories.remove(&story_id);

        assert!(removed.is_some(), "Could not delete: Story ID not found!");
    }
    pub fn delete_update(&mut self, story_id: u64, update_index: usize) {
        let story = self.stories.get_mut(&story_id)
            .expect("Could not delete: Story ID not found!");

        assert!(
            update_index < story.updates.len(),
            "Could not delete: Update index out of bounds!"
        );

        // This removes the update and shifts all subsequent updates down by 1 index.
        story.updates.remove(update_index);
    }

    //endregion
}