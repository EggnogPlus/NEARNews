use near_sdk::store::LookupMap;
use near_sdk::json_types::{U128, U64};
use near_sdk::{
    env, near, near_bindgen, AccountId, BorshStorageKey,
    NearToken, PanicOnDefault,
};

/* test commands

# Create Contract
near contract call-function as-transaction nearnews.obarclay.testnet new_news_region \
  json-args '{"admin": "obarclay.testnet", "region": "Global", "expiration": "86400000", "stake": "10000000000000000000000"}' \
  prepaid-gas '100.0 Tgas' \
  attached-deposit '0 NEAR' \
  sign-as obarclay.testnet \
  network-config testnet \
  sign-with-keychain \
  send

# Create Story
near contract call-function as-transaction nearnews.obarclay.testnet create_story \
  json-args '{"description": "My very first test story on the blockchain!", "file_link": "https://example.com/image.png"}' \
  prepaid-gas '100.0 Tgas' \
  attached-deposit '0.01 NEAR' \
  sign-as obarclay.testnet \
  network-config testnet \
  sign-with-keychain \
  send

 */

/* Re-deploy contract
cargo near buid
near deploy $CONTRACT_ID target/near/NEARNews.wasm
*/

/* See transactions
https://testnet.nearblocks.io/txns/<Transaction ID>
*/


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

#[near(serializers = [json, borsh])]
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
    /// Returns true if the story update's interactive window is still open
    pub fn is_active(&self, expiration_ms: u64) -> bool {
        let current_time = env::block_timestamp_ms();
        let expiration_time = self.created_at.0 + expiration_ms;
        current_time <= expiration_time
    }
}
#[near(serializers = [json, borsh])]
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
}

#[near(contract_state)]
#[derive(PanicOnDefault)]
pub struct NEARNewsContract {
    pub admin: AccountId,
    pub next_story_id: u64,
    pub stories: LookupMap<u64, Story>,
    pub reputation: LookupMap<AccountId, U64>,
    pub balance: LookupMap<AccountId, U128>,
    pub region: String,
    pub expiration: U64,
    pub stake: NearToken,
    pub user_story_votes: LookupMap<AccountId, Vec<u64>>,
    pub user_update_votes: LookupMap<AccountId, Vec<(u64, usize)>>,
}

#[near_bindgen]
impl NEARNewsContract {
    #[init]
    pub fn new_news_region(admin: Option<AccountId>, region: String, expiration: U64, stake: NearToken) -> Self {
        let actual_admin = admin.unwrap_or_else(|| env::predecessor_account_id());
        Self {
            admin: actual_admin,
            next_story_id: 0,
            stories: LookupMap::new(StorageKey::Stories),
            reputation: LookupMap::new(StorageKey::Reputation),
            balance: LookupMap::new(StorageKey::Balance),
            region,
            expiration,
            stake,
            user_story_votes: LookupMap::new(StorageKey::UserStoryVotes),   // Initialize
            user_update_votes: LookupMap::new(StorageKey::UserUpdateVotes), // Initialize
        }
    }

    fn validate_pay(&self) {
        let attached_funds: NearToken = env::attached_deposit();
        assert!(
            attached_funds.as_near() >= self.stake.as_near(),
            "You must attach at least the set stake amount as a security deposit to post."
        );
    }

    /// ...also returns rep.
    fn validate_user(&mut self) -> U64 {
        let caller = env::predecessor_account_id();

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

    /// Move logic to actual Story
    // /// Returns true if the story's interactive window is still open
    // fn is_story_active(&self, story: &Story) -> bool {
    //     let current_time = env::block_timestamp_ms();
    //     let expiration_time = story.created_at.0 + self.expiration.0;
    //     current_time <= expiration_time
    // }
    //
    // /// Enforces that an action can only happen while the story is open
    // fn assert_story_active(&self, story: &Story) {
    //     assert!(
    //         self.is_story_active(story),
    //         "This timeline has expired! Interactive window is closed."
    //     );
    // }

    #[payable]
    pub fn create_story(&mut self, description: String, file_link: String) -> u64 {
        self.validate_user();
        self.validate_pay();

        let story_id = self.next_story_id;
        let new_story = Story {
            story_id,
            user_id: env::predecessor_account_id(),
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

    #[payable]
    pub fn create_update(&mut self, story_id: u64, update_description: String, file_link: String) {
        self.validate_user();
        self.validate_pay();

        let story = self.stories.get_mut(&story_id)
            .expect("Story layout target not found matching that ID");

        // self.assert_story_active(&story);
        story.assert_active(self.expiration.0);

        let new_update = StoryUpdate {
            user_id: env::predecessor_account_id(),
            created_at: U64::from(env::block_timestamp_ms()),
            status: PostStatus::Pending,
            update_description,
            file_link,
            upvotes: U64(0),
            downvotes: U64(0),
        };

        story.updates.push(new_update);
    }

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


    /// Judge, Jury, Execute Story.
    /// (Have to manually close a "finished" story as stateless timing...)
    pub fn jje_story(&mut self, story_id: u64) {
        let story = self.stories.get_mut(&story_id)
            .expect("Story target not found matching that ID");

        assert!(!story.is_active(self.expiration.0), "Cannot settle this story; voting is still open!");
        assert_eq!(story.status, PostStatus::Accepted, "Cannot judge an already judged story!");

        if story.downvotes.0 > story.upvotes.0 {
            self.stories.remove(&story_id);
        } else {
            story.status = PostStatus::Accepted;
        }
    }

    /// Judge, Jury, Execute Story Update.
    /// (Have to manually close a "finished" story as stateless timing...)
    pub fn jje_update(&mut self, story_id: u64, update_index: usize) {
        let story = self.stories.get_mut(&story_id)
            .expect("Story target not found matching that ID");

        let update = story.updates.get_mut(update_index)
            .expect("Update index not found inside this story timeline");

        assert!(update.is_active(self.expiration.0), "Cannot settle this update; voting is still open!");
        assert_eq!(update.status, PostStatus::Accepted, "Cannot judge an already judged update!");

        if update.downvotes.0 > update.upvotes.0 {
            story.updates.remove(update_index);
        } else {
            update.status = PostStatus::Accepted;
        }
    }
}