// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ReturnLedger} from "../src/ReturnLedger.sol";

contract DeployReturnLedger is Script {
    address internal constant TUSD8 = 0x456569838f1d43009A91ebA4263147Afd7233483;
    address internal constant MERCHANT = 0xA4E6E9f41BA2615Fd1C89348Bd8b86e93fAf301b;

    function run() external returns (ReturnLedger ledger) {
        require(block.chainid == 44005, "Aevum testnet required");
        require(TUSD8.code.length != 0, "tUSD8 missing");
        vm.startBroadcast();
        (, address deployer,) = vm.readCallers();
        require(deployer == MERCHANT, "Use the aevum-merchant account");
        ledger = new ReturnLedger(IERC20(TUSD8));
        vm.stopBroadcast();
        console.log("ReturnLedger", address(ledger));
    }
}
