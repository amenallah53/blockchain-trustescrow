// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title TrustEscrow
 * @notice Escrow décentralisé pour missions freelance.
 *
 * Les paiements sont comptés séparément des dépôts d'arbitrage. Les dépôts
 * sont remboursables sans litige et consommés comme réserve en cas de litige.
 * L'intégration de jury ci-dessous est une démonstration locale avec
 * sélection d'adresses par l'arbitre ; elle ne fournit pas de hasard vérifiable
 * ni une décentralisation complète en production.
 */
contract TrustEscrow is ReentrancyGuard {
    // ------------------------------------------------------------------
    // Constantes
    // ------------------------------------------------------------------

    uint256 public constant SUBMISSION_TIMEOUT = 7 days;
    uint256 public constant APPROVAL_TIMEOUT = 7 days;
    uint256 public constant ACCEPTANCE_TIMEOUT = 7 days;

    /// @notice Dépôt d'arbitrage exigé à parts égales aux deux parties.
    uint256 public constant ARBITRATION_DEPOSIT = 0.025 ether;
    uint256 public constant JURY_SIZE = 5;

    uint256 public constant MAX_DESCRIPTION_LENGTH = 280;
    uint256 public constant MAX_URI_LENGTH = 512;
    uint256 public constant MAX_REASON_LENGTH = 280;

    // ------------------------------------------------------------------
    // Types
    // ------------------------------------------------------------------

    enum Status { Created, Accepted, Submitted, Disputed, Completed, Refunded, Cancelled }

    struct Project {
        uint256 id;
        address payable client;
        address payable freelancer;
        uint256 amount;
        Status status;
        string description;
        string deliveryURI;
        uint256 createdAt;
        uint256 acceptedAt;
        uint256 submittedAt;
        uint256 acceptanceDeadline;
        uint256 clientDeposit;
        uint256 freelancerDeposit;
        bool arbitrationConsumed;
        bool arbitrationRefunded;
        bool arbitrationRewardsDistributed;
        address disputedBy;
    }

    struct Jury {
        address[] selected;
        uint256 commitDeadline;
        uint256 revealDeadline;
        bool selectedOnce;
        bool finalized;
        bool freelancerDecision;
        uint256 revealCount;
        uint256 freelancerVotes;
    }

    // ------------------------------------------------------------------
    // État
    // ------------------------------------------------------------------

    address public immutable arbitrator;
    uint256 public projectCounter;
    uint256 public totalEscrowed;
    uint256 public totalArbitrationDeposits;
    uint256 public totalWithdrawalCredits;

    mapping(uint256 => Project) private projects;
    mapping(address => uint256[]) private clientProjectIds;
    mapping(address => uint256[]) private freelancerProjectIds;
    mapping(address => uint256) private withdrawalBalance;

    mapping(address => bool) public registeredJurors;
    mapping(uint256 => Jury) private juries;
    mapping(uint256 => mapping(address => bytes32)) private voteCommitments;
    mapping(uint256 => mapping(address => bool)) private jurorRevealed;
    mapping(uint256 => mapping(address => bool)) private jurorRewarded;

    // ------------------------------------------------------------------
    // Événements
    // ------------------------------------------------------------------

    event ProjectCreated(uint256 indexed id, address indexed client, address indexed freelancer, uint256 amount, uint256 arbitrationDeposit, uint256 acceptanceDeadline, string description);
    event ProjectAccepted(uint256 indexed id, address indexed freelancer, uint256 arbitrationDeposit);
    event WorkSubmitted(uint256 indexed id, address indexed freelancer, string deliveryURI);
    event DisputeRaised(uint256 indexed id, address indexed by, string reason);
    event DisputeResolved(uint256 indexed id, address indexed arbitrator, bool freelancerPaid);
    event PaymentReleased(uint256 indexed id, address indexed freelancer, uint256 amount);
    event PaymentClaimed(uint256 indexed id, address indexed freelancer, uint256 amount);
    event ProjectRefunded(uint256 indexed id, address indexed client, uint256 amount);
    event ProjectCancelled(uint256 indexed id, address indexed client, uint256 amount);
    event ArbitrationDepositCredited(uint256 indexed id, address indexed party, uint256 amount);
    event ArbitrationReserveConsumed(uint256 indexed id, uint256 amount);
    event AcceptanceRefund(uint256 indexed id, address indexed by, address indexed client, uint256 projectAmount, uint256 depositAmount);
    event WithdrawalCredited(address indexed account, uint256 amount);
    event Withdrawn(address indexed account, uint256 amount);
    event JurorRegistered(address indexed juror);
    event JurorRemoved(address indexed juror);
    event JurySelected(uint256 indexed id, address[] jurors);
    event VoteCommitted(uint256 indexed id, address indexed juror);
    event VoteRevealed(uint256 indexed id, address indexed juror, bool freelancerPaid);
    event JuryFinalized(uint256 indexed id, bool freelancerPaid, uint256 revealCount);
    event JurorRewardCredited(uint256 indexed id, address indexed juror, uint256 amount);

    // ------------------------------------------------------------------
    // Modificateurs
    // ------------------------------------------------------------------

    modifier projectExists(uint256 _id) { require(_id > 0 && _id <= projectCounter, "Project does not exist"); _; }
    modifier onlyClient(uint256 _id) { require(msg.sender == projects[_id].client, "Only client"); _; }
    modifier onlyFreelancer(uint256 _id) { require(msg.sender == projects[_id].freelancer, "Only designated freelancer"); _; }
    modifier onlyArbitrator() { require(msg.sender == arbitrator, "Only arbitrator"); _; }
    modifier inStatus(uint256 _id, Status _expected) { require(projects[_id].status == _expected, "Invalid status"); _; }

    constructor(address _arbitrator) {
        require(_arbitrator != address(0), "Invalid arbitrator");
        arbitrator = _arbitrator;
    }

    // ------------------------------------------------------------------
    // Fonctions métier
    // ------------------------------------------------------------------

    /// @notice Ancienne interface : le montant du projet est msg.value moins le dépôt.
    function createProject(address payable _freelancer, string calldata _description)
        external payable returns (uint256 id)
    {
        id = _createProject(_freelancer, _description, msg.value - _validateCreationValue(msg.value));
    }

    /// @notice Interface explicite : vérifie exactement paymentAmount + le dépôt client.
    function createProject(address payable _freelancer, string calldata _description, uint256 _paymentAmount)
        external payable returns (uint256 id)
    {
        require(msg.value == _paymentAmount + ARBITRATION_DEPOSIT, "Incorrect total value");
        id = _createProject(_freelancer, _description, _paymentAmount);
    }

    function _validateCreationValue(uint256 value) private pure returns (uint256 deposit) {
        require(value > ARBITRATION_DEPOSIT, "Amount must be greater than deposit");
        deposit = ARBITRATION_DEPOSIT;
    }

    function _createProject(address payable _freelancer, string calldata _description, uint256 _paymentAmount)
        private returns (uint256 id)
    {
        require(_paymentAmount > 0, "Amount must be greater than 0");
        require(_freelancer != address(0), "Invalid freelancer address");
        require(_freelancer != msg.sender, "Client cannot be freelancer");
        require(bytes(_description).length > 0, "Description required");
        require(bytes(_description).length <= MAX_DESCRIPTION_LENGTH, "Description too long");
        require(msg.sender != arbitrator && _freelancer != arbitrator, "Arbitrator cannot be a party");

        id = ++projectCounter;
        uint256 deadline = block.timestamp + ACCEPTANCE_TIMEOUT;
        totalEscrowed += _paymentAmount;
        totalArbitrationDeposits += ARBITRATION_DEPOSIT;

        projects[id] = Project({
            id: id,
            client: payable(msg.sender),
            freelancer: _freelancer,
            amount: _paymentAmount,
            status: Status.Created,
            description: _description,
            deliveryURI: "",
            createdAt: block.timestamp,
            acceptedAt: 0,
            submittedAt: 0,
            acceptanceDeadline: deadline,
            clientDeposit: ARBITRATION_DEPOSIT,
            freelancerDeposit: 0,
            arbitrationConsumed: false,
            arbitrationRefunded: false,
            arbitrationRewardsDistributed: false,
            disputedBy: address(0)
        });

        clientProjectIds[msg.sender].push(id);
        freelancerProjectIds[_freelancer].push(id);
        emit ProjectCreated(id, msg.sender, _freelancer, _paymentAmount, ARBITRATION_DEPOSIT, deadline, _description);
    }

    /// @notice Le freelance désigné accepte la mission (RM04).
    function acceptProject(uint256 _id)
        external payable
        nonReentrant
        projectExists(_id)
        onlyFreelancer(_id)
        inStatus(_id, Status.Created)
    {
        Project storage p = projects[_id];
        require(block.timestamp < p.acceptanceDeadline, "Acceptance deadline expired");
        require(msg.value == ARBITRATION_DEPOSIT, "Incorrect arbitration deposit");

        p.freelancerDeposit = ARBITRATION_DEPOSIT;
        p.status = Status.Accepted;
        p.acceptedAt = block.timestamp;
        totalArbitrationDeposits += ARBITRATION_DEPOSIT;
        emit ProjectAccepted(_id, msg.sender, ARBITRATION_DEPOSIT);
    }

    /// @notice Le client annule une mission non acceptée et récupère ses fonds.
    function cancelProject(uint256 _id)
        external
        nonReentrant
        projectExists(_id)
        onlyClient(_id)
        inStatus(_id, Status.Created)
    {
        Project storage p = projects[_id];
        p.status = Status.Cancelled;
        totalEscrowed -= p.amount;
        _refundArbitration(p);
        emit ProjectCancelled(_id, p.client, p.amount);
        _credit(p.client, p.amount);
        emit ProjectRefunded(_id, p.client, p.amount);
    }

    /// @notice Remboursement permissionless après expiration de l'acceptation.
    function refundUnacceptedProject(uint256 _id)
        external
        nonReentrant
        projectExists(_id)
        inStatus(_id, Status.Created)
    {
        Project storage p = projects[_id];
        require(block.timestamp >= p.acceptanceDeadline, "Acceptance deadline not reached");
        p.status = Status.Cancelled;
        totalEscrowed -= p.amount;
        _refundArbitration(p);
        _credit(p.client, p.amount);
        emit ProjectCancelled(_id, p.client, p.amount);
        emit AcceptanceRefund(_id, msg.sender, p.client, p.amount, p.clientDeposit);
    }

    /// @notice Le freelance soumet le travail via une référence hors chaîne (RM05).
    function submitWork(uint256 _id, string calldata _deliveryURI)
        external
        projectExists(_id)
        onlyFreelancer(_id)
        inStatus(_id, Status.Accepted)
    {
        require(bytes(_deliveryURI).length > 0, "Delivery URI required");
        require(bytes(_deliveryURI).length <= MAX_URI_LENGTH, "Delivery URI too long");
        Project storage p = projects[_id];
        p.deliveryURI = _deliveryURI;
        p.status = Status.Submitted;
        p.submittedAt = block.timestamp;
        emit WorkSubmitted(_id, msg.sender, _deliveryURI);
    }

    /// @notice Le client valide la livraison : le paiement est libéré (RM06, RM07).
    function approveWork(uint256 _id)
        external
        nonReentrant
        projectExists(_id)
        onlyClient(_id)
        inStatus(_id, Status.Submitted)
    {
        Project storage p = projects[_id];
        p.status = Status.Completed;
        totalEscrowed -= p.amount;
        _refundArbitration(p);
        emit PaymentReleased(_id, p.freelancer, p.amount);
        _transfer(p.freelancer, p.amount);
    }

    /// @notice Le freelance réclame le paiement si le client reste silencieux
    ///         après APPROVAL_TIMEOUT (RM13).
    function claimPayment(uint256 _id)
        external
        nonReentrant
        projectExists(_id)
        onlyFreelancer(_id)
        inStatus(_id, Status.Submitted)
    {
        Project storage p = projects[_id];
        require(block.timestamp >= p.submittedAt + APPROVAL_TIMEOUT, "Approval timeout not reached");
        p.status = Status.Completed;
        totalEscrowed -= p.amount;
        _refundArbitration(p);
        emit PaymentClaimed(_id, p.freelancer, p.amount);
        _transfer(p.freelancer, p.amount);
    }

    /**
     * @notice Ouvre un litige (RM08, RM12).
     *
     * - Après soumission (`Submitted`) : le client ou le freelance peut ouvrir
     *   un litige.
     * - Après acceptation (`Accepted`) : seul le client peut ouvrir un litige,
     *   et uniquement après SUBMISSION_TIMEOUT, si le freelance n'a jamais
     *   soumis. Cela évite qu'un freelance silencieux ne bloque les fonds.
     */
    function raiseDispute(uint256 _id, string calldata _reason)
        external
        projectExists(_id)
    {
        Project storage p = projects[_id];
        if (p.status == Status.Accepted) {
            require(msg.sender == p.client, "Only client can dispute before submission");
            require(block.timestamp >= p.acceptedAt + SUBMISSION_TIMEOUT, "Submission timeout not reached");
        } else if (p.status == Status.Submitted) {
            require(msg.sender == p.client || msg.sender == p.freelancer, "Only a party can dispute");
        } else {
            revert("Invalid status");
        }

        require(p.freelancerDeposit == ARBITRATION_DEPOSIT, "Arbitration reserve not fully funded");
        require(p.clientDeposit == ARBITRATION_DEPOSIT, "Arbitration reserve not fully funded");
        require(bytes(_reason).length > 0, "Reason required");
        require(bytes(_reason).length <= MAX_REASON_LENGTH, "Reason too long");

        p.status = Status.Disputed;
        p.disputedBy = msg.sender;
        p.arbitrationConsumed = true;
        totalArbitrationDeposits -= ARBITRATION_DEPOSIT * 2;
        emit ArbitrationReserveConsumed(_id, ARBITRATION_DEPOSIT * 2);
        emit DisputeRaised(_id, msg.sender, _reason);
    }

    /**
     * @notice L'arbitre tranche le litige (RM09).
     * @param _payFreelancer true = paie le freelance (Completed),
     *                       false = rembourse le client (Refunded).
     */
    function resolveDispute(uint256 _id, bool _payFreelancer)
        external
        nonReentrant
        projectExists(_id)
        onlyArbitrator
        inStatus(_id, Status.Disputed)
    {
        Project storage p = projects[_id];
        require(p.arbitrationConsumed, "Arbitration reserve not consumed");
        require(!juries[_id].selectedOnce, "Use finalizeJury after jury selection");

        // Compatibility fallback: with no jury selected, return the 0.05 ETH
        // reserve equally to both parties through pull payments.
        p.arbitrationRewardsDistributed = true;
        _credit(p.client, ARBITRATION_DEPOSIT);
        _credit(p.freelancer, ARBITRATION_DEPOSIT);

        totalEscrowed -= p.amount;

        p.status = _payFreelancer ? Status.Completed : Status.Refunded;
        emit DisputeResolved(_id, msg.sender, _payFreelancer);

        if (_payFreelancer) {
            emit PaymentReleased(_id, p.freelancer, p.amount);
            _transfer(p.freelancer, p.amount);
        } else {
            emit ProjectRefunded(_id, p.client, p.amount);
            _transfer(p.client, p.amount);
        }
    }

    // ------------------------------------------------------------------
    // Dépôts, crédits et décentralisation préparée
    // ------------------------------------------------------------------

    function registerJuror() external {
        require(!registeredJurors[msg.sender], "Juror already registered");
        registeredJurors[msg.sender] = true;
        emit JurorRegistered(msg.sender);
    }

    function unregisterJuror() external {
        require(registeredJurors[msg.sender], "Juror not registered");
        registeredJurors[msg.sender] = false;
        emit JurorRemoved(msg.sender);
    }

    function selectJury(uint256 _id, address[] calldata _jurors)
        external
        onlyArbitrator
        projectExists(_id)
        inStatus(_id, Status.Disputed)
    {
        Project storage p = projects[_id];
        require(p.arbitrationConsumed, "Arbitration reserve not consumed");
        Jury storage j = juries[_id];
        require(!j.selectedOnce, "Jury already selected");
        require(_jurors.length == JURY_SIZE, "Five jurors required");

        for (uint256 i = 0; i < _jurors.length; i++) {
            require(_jurors[i] != address(0), "Invalid juror");
            require(registeredJurors[_jurors[i]], "Juror not registered");
            require(_jurors[i] != p.client && _jurors[i] != p.freelancer, "Party cannot be juror");
            for (uint256 k = 0; k < i; k++) require(_jurors[k] != _jurors[i], "Duplicate juror");
            j.selected.push(_jurors[i]);
        }

        j.selectedOnce = true;
        j.commitDeadline = block.timestamp + 2 days;
        j.revealDeadline = block.timestamp + 4 days;
        emit JurySelected(_id, _jurors);
    }

    function commitVote(uint256 _id, bytes32 _commitment)
        external
        projectExists(_id)
        inStatus(_id, Status.Disputed)
    {
        Jury storage j = juries[_id];
        require(j.selectedOnce, "Jury not selected");
        require(block.timestamp < j.commitDeadline, "Commit deadline reached");
        require(_isSelected(_id, msg.sender), "Not selected juror");
        require(voteCommitments[_id][msg.sender] == bytes32(0), "Vote already committed");
        require(_commitment != bytes32(0), "Invalid commitment");
        voteCommitments[_id][msg.sender] = _commitment;
        emit VoteCommitted(_id, msg.sender);
    }

    function revealVote(uint256 _id, bool _freelancerPaid, bytes32 _salt)
        external
        projectExists(_id)
        inStatus(_id, Status.Disputed)
    {
        Jury storage j = juries[_id];
        require(j.selectedOnce, "Jury not selected");
        require(block.timestamp >= j.commitDeadline, "Reveal not started");
        require(block.timestamp < j.revealDeadline, "Reveal deadline reached");
        require(_isSelected(_id, msg.sender), "Not selected juror");
        require(!jurorRevealed[_id][msg.sender], "Vote already revealed");
        bytes32 commitment = voteCommitments[_id][msg.sender];
        require(commitment != bytes32(0), "No committed vote");
        require(keccak256(abi.encodePacked(_freelancerPaid, _salt, msg.sender)) == commitment, "Invalid reveal");

        jurorRevealed[_id][msg.sender] = true;
        j.revealCount++;
        if (_freelancerPaid) j.freelancerVotes++;
        emit VoteRevealed(_id, msg.sender, _freelancerPaid);
    }

    function finalizeJury(uint256 _id)
        external
        nonReentrant
        projectExists(_id)
        onlyArbitrator
        inStatus(_id, Status.Disputed)
    {
        Project storage p = projects[_id];
        Jury storage j = juries[_id];
        require(j.selectedOnce, "Jury not selected");
        require(block.timestamp >= j.revealDeadline, "Reveal deadline not reached");
        require(!j.finalized, "Jury already finalized");

        j.finalized = true;
        j.freelancerDecision = j.freelancerVotes * 2 > j.revealCount;

        uint256 reward = (ARBITRATION_DEPOSIT * 2) / JURY_SIZE;
        uint256 distributed;
        for (uint256 i = 0; i < j.selected.length; i++) {
            address juror = j.selected[i];
            if (jurorRevealed[_id][juror] && !jurorRewarded[_id][juror]) {
                jurorRewarded[_id][juror] = true;
                distributed += reward;
                _credit(payable(juror), reward);
                emit JurorRewardCredited(_id, juror, reward);
            }
        }

        uint256 undistributed = (ARBITRATION_DEPOSIT * 2) - distributed;
        if (undistributed > 0) {
            uint256 half = undistributed / 2;
            _credit(p.client, half);
            _credit(p.freelancer, undistributed - half);
        }

        j.selectedOnce = true;
        emit JuryFinalized(_id, j.freelancerDecision, j.revealCount);

        totalEscrowed -= p.amount;
        p.status = j.freelancerDecision ? Status.Completed : Status.Refunded;
        emit DisputeResolved(_id, msg.sender, j.freelancerDecision);
        if (j.freelancerDecision) {
            emit PaymentReleased(_id, p.freelancer, p.amount);
            _transfer(p.freelancer, p.amount);
        } else {
            emit ProjectRefunded(_id, p.client, p.amount);
            _transfer(p.client, p.amount);
        }
    }

    function withdrawalBalanceOf(address _account) external view returns (uint256) {
        return withdrawalBalance[_account];
    }

    function withdraw() external nonReentrant {
        uint256 amount = withdrawalBalance[msg.sender];
        require(amount > 0, "No withdrawal balance");
        withdrawalBalance[msg.sender] = 0;
        totalWithdrawalCredits -= amount;
        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        require(ok, "Transfer failed");
        emit Withdrawn(msg.sender, amount);
    }

    // ------------------------------------------------------------------
    // Lecture
    // ------------------------------------------------------------------

    function getProject(uint256 _id) external view projectExists(_id) returns (Project memory) { return projects[_id]; }
    function getProjectsByClient(address _client) external view returns (uint256[] memory) { return clientProjectIds[_client]; }
    function getProjectsByFreelancer(address _freelancer) external view returns (uint256[] memory) { return freelancerProjectIds[_freelancer]; }
    function totalLocked() external view returns (uint256) { return totalEscrowed; }
    function getTimeouts() external pure returns (uint256 submission, uint256 approval) { return (SUBMISSION_TIMEOUT, APPROVAL_TIMEOUT); }
    function getAcceptanceTimeout() external pure returns (uint256) { return ACCEPTANCE_TIMEOUT; }
    function getArbitrationDeposit() external pure returns (uint256) { return ARBITRATION_DEPOSIT; }

    // ------------------------------------------------------------------
    // Interne
    // ------------------------------------------------------------------

    function _refundArbitration(Project storage p) private {
        if (!p.arbitrationRefunded && !p.arbitrationConsumed && p.status != Status.Disputed) {
            uint256 total = p.clientDeposit + p.freelancerDeposit;
            if (total > 0) {
                p.arbitrationRefunded = true;
                totalArbitrationDeposits -= total;
                if (p.clientDeposit > 0) _credit(p.client, p.clientDeposit);
                if (p.freelancerDeposit > 0) _credit(p.freelancer, p.freelancerDeposit);
                emit ArbitrationDepositCredited(p.id, p.client, p.clientDeposit);
                if (p.freelancerDeposit > 0) emit ArbitrationDepositCredited(p.id, p.freelancer, p.freelancerDeposit);
            }
        }
    }

    function _credit(address payable _account, uint256 _amount) private {
        if (_amount == 0) return;
        withdrawalBalance[_account] += _amount;
        totalWithdrawalCredits += _amount;
        emit WithdrawalCredited(_account, _amount);
    }

    function _isSelected(uint256 _id, address _juror) private view returns (bool) {
        address[] storage selected = juries[_id].selected;
        for (uint256 i = 0; i < selected.length; i++) if (selected[i] == _juror) return true;
        return false;
    }

    function _transfer(address payable _to, uint256 _amount) private {
        (bool ok, ) = _to.call{value: _amount}("");
        require(ok, "Transfer failed");
    }
}
