import Principal "mo:base/Principal";
import Nat "mo:base/Nat";
import Text "mo:base/Text";
import HashMap "mo:base/HashMap";
import Debug "mo:base/Debug";
import Iter "mo:base/Iter";


actor Token{

    var owner : Principal= Principal.fromText("vjz3a-6ikub-avb46-s6qbb-caksw-ycru4-dyupk-2zkgv-7w5ev-5pwb4-kae"); // it command line id
    // here we are using Principle type becouse we need to make identity for owner
    // we can get pricipal of current canister by   dfx identity get-principal
    // we need to set our principle in ternimal by      OWNER_PUBLIC_KEY="principal \"$( \dfx identity get-principal )\""
    // we can check if it give correct output by       echo $OWNER_PUBLIC_KEY

    // you can pass this to function by     dfx canister call token balanceOf "( $OWNER_PUBLIC_KEY )"

    // view all of this in readme file
    var totalSupply : Nat = 1000000000;
    var symbol : Text ="DANG";

    var balances = HashMap.HashMap<Principal,Nat>(1,Principal.equal,Principal.hash);
    // hashMap is datatype in mtoko whcih contain key value pair
    // here we are passing owner/user  and thier amount 

    // balances.put(owner,totalSupply); 
    // we have mmove this into postupgrade methord
    if(balances.size() < 1){ // ie hashmap is empty it is condition after restart
            balances.put(owner,totalSupply);
    };

    stable var balanceEntries :[(Principal,Nat)]=[];
    // we need to used this arrray of tuble becouse hashmap get reset everytime we deploy 
    // so we need to store data in array defore deploy and send data to hashmap after deploy
    // we need to used this methord becouses hashmap is not stable 
    // we cannot fully use array as it is expensive datatype
    // we are going to use preupgrade and postupgrade methord for this 

    public query func balanceOf(who:Principal):async Nat {
        let balance : Nat = switch (balances.get(who)){
            case null 0;
            case (?result) result;
        };
        // here we have to used above switch statement couse HashMap give Option as output
        return balance;
    };

    public query func getSymbol() : async Text{
        return symbol;
    };

    public shared(msg) func payOut() : async Text{
        // here by using shared we can get Principal id of caller which is store in msg
        Debug.print(debug_show(msg.caller)); // by caller we access it   it is anonamous id 

        if(balances.get(msg.caller) == null){
            let amount = 10000;
            // balances.put( msg.caller,amount);
            // return "success";
            let result : Text = await transfer(msg.caller, amount);
            return result;
            // we need to use tranfer function here else it is not optimal and there will be infinite token 
            // read  Readme.md file charge canister
        }else{
            return "you already clamied";
        }
        // you can test it by     dfx canister call token payOut
    };

    public shared(msg) func transfer (to: Principal, amount : Nat) : async Text{
        // we can get from Principal from msg.caller

        let fromBalance = await balanceOf(msg.caller);
        if(fromBalance > amount){
            let newFromBalance : Nat = fromBalance - amount;
            balances.put(msg.caller,newFromBalance);
            // in above we subtracted amount from sender

            let toBalance = await balanceOf(to);
            let newToBalance : Nat = toBalance + amount;
            balances.put(to, newToBalance);
            // in above we add amound in reciver

            return "success";
        }else{
            return " insufficient amount";
        }
    };

    system func preupgrade() {
        balanceEntries := Iter.toArray(balances.entries());
        // here we are copying hashmap into array 
        // we use Iter to conver it and entries() to make hashmap convertable
    };

    system func postupgrade(){
        balances := HashMap.fromIter<Principal,Nat>(balanceEntries.vals(), 1,Principal.equal,Principal.hash);
        // here we are coping array into hashmap 
        // above function are requiered to convert from array into Hashmap

        if(balances.size() < 1){ // ie hashmap is empty it is condition after restart
            balances.put(owner,totalSupply);
        }
    }
}