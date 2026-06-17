![nearnewsAdmin.png](./docs/nearnewsAdmin.png)

# NEARNews
NEARNews was created from the need in the modern era of trust. In modern day, the internet is most people's only way to learn about news happening close and far to them, even while misinformation and censorship is rampant. Centralized news media and Web2 social platforms suffer from editorial bias, algorithmic manipulation, and a lack of accountability for publishing false information.
With NEARNews, I give back the vote of truth back to the people where anyone with NNT (NEARNews Token) can post a Story or Story Update and vote on posted Stories/Updates to say if they’re true or not.

People are motivated to post on NEARNews as the more correct posts you make, the more NNT you receive and the more your reputation goes up. A user's reputation is how many votes a user has on an issue, this helps curve the impact of fake/bot or untrustworthy accounts skewing votes.


![img.png](docs/img.png)


## Relevant Commands Used

### Create Contract
>cargo near build non-reproducible-wasm
 
>near deploy nearnews.obarclay.testnet target/near/NEARNews.wasm

>near contract call-function as-transaction nearnews.obarclay.testnet new \
json-args '{"admin": "obarclay.testnet", "expiration": "600000", "nnt_contract_id": "nnftoken.obarclay.testnet", "nnt_stake_amount": "10"}' \
prepaid-gas '100.0 Tgas' \
attached-deposit '0 NEAR' \
sign-as obarclay.testnet \
network-config testnet \
sign-with-keychain \
send

## Re-deploy contract
>cargo near build

>near deploy nearnews.obarclay.testnet target/near/NEARNews.wasm

### Deploy frontend
> cd frontend

> npm run dev

### Create New Story (direct func.)
>near contract call-function as-transaction nnftoken.obarclay.testnet ft_transfer_call \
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

### Create FT
>near contract deploy $FT_CONTRACT_ID \
use-global-account-id ft.globals.primitives.testnet \
with-init-call new \
json-args '{
"owner_id": "obarclay.testnet",
"total_supply": "1000000000000000",
"metadata": {
"spec": "ft-1.0.0",
"name": "NEARNews Token",                                                                   
"symbol": "NNT",
"decimals": 6
}
}' \
prepaid-gas '100.0 Tgas' \
attached-deposit '0 NEAR' \
network-config testnet \
sign-with-keychain \
send


...more commands in lib.rs

## Common Issues

### CORS
If getting a CORS error, trying changing the config.ts RPC_URL to the other given url, otherwise leave it for a few minutes and come back

### Too Many Requests
Like CORS, trying changing the config.ts RPC_URL to the other given url, otherwise leave it for a few minutes and come back
