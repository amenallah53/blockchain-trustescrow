// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @dev Contrat de TEST uniquement (ne pas déployer en production).
 *      Sert à simuler :
 *        - un portefeuille qui refuse les ETH (rejectEther)
 *        - une tentative de réentrance pendant un remboursement (armAttack)
 */
contract MockActor {
    bool public rejectEther;
    bool public attackOnReceive;
    address public attackTarget;
    uint256 public attackId;
    bool public reentrancyAttempted;
    bool public reentrancySucceeded;

    function setRejectEther(bool _v) external {
        rejectEther = _v;
    }

    function armAttack(address _target, uint256 _id) external {
        attackOnReceive = true;
        attackTarget = _target;
        attackId = _id;
    }

    /// @dev Relaie un appel quelconque (permet au mock d'être client/freelance).
    function execute(address _target, bytes calldata _data) external payable returns (bytes memory) {
        (bool ok, bytes memory ret) = _target.call{value: msg.value}(_data);
        if (!ok) {
            assembly {
                revert(add(ret, 32), mload(ret))
            }
        }
        return ret;
    }

    receive() external payable {
        require(!rejectEther, "MockActor: rejects ether");
        if (attackOnReceive) {
            attackOnReceive = false;
            reentrancyAttempted = true;
            // Tentative de se faire rembourser une 2e fois pendant le 1er remboursement.
            (bool ok, ) = attackTarget.call(abi.encodeWithSignature("cancelProject(uint256)", attackId));
            reentrancySucceeded = ok;
        }
    }
}
