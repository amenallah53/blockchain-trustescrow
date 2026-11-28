// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title TrustEscrow
 * @notice Escrow décentralisé pour missions freelance.
 *
 * Le client dépose les ETH à la création de la mission. Les fonds restent
 * bloqués dans le contrat et ne sont libérés que selon les règles métier :
 *
 *   Created   --acceptProject-->  Accepted
 *   Created   --cancelProject-->  Cancelled   (remboursement du client)
 *   Accepted  --submitWork----->  Submitted
 *   Accepted  --raiseDispute--->  Disputed    (client, après SUBMISSION_TIMEOUT)
 *   Submitted --approveWork---->  Completed   (paiement du freelance)
 *   Submitted --claimPayment--->  Completed   (freelance, après APPROVAL_TIMEOUT)
 *   Submitted --raiseDispute--->  Disputed
 *   Disputed  --resolveDispute->  Completed   (paiement du freelance)
 *                              or Refunded    (remboursement du client)
 *
 * Completed, Refunded et Cancelled sont des états terminaux (RM10).
 *
 * Les deux délais (RM12, RM13) évitent qu'une partie silencieuse ne bloque
 * définitivement les fonds : le client peut ouvrir un litige si le freelance
 * accepte sans jamais soumettre, et le freelance peut réclamer le paiement si
 * le client ne valide pas après la soumission.
 *
 * Hors chaîne : la livraison (fichier, dépôt Git...) n'est jamais stockée
 * sur la blockchain, seulement une référence (`deliveryURI`).
 * Aucune donnée personnelle ne doit être inscrite dans `description`.
 */
contract TrustEscrow is ReentrancyGuard {
    // ------------------------------------------------------------------
    // Constantes
    // ------------------------------------------------------------------

    /// @notice Délai laissé au freelance pour soumettre après acceptation.
    uint256 public constant SUBMISSION_TIMEOUT = 7 days;

    /// @notice Délai laissé au client pour valider après soumission.
    uint256 public constant APPROVAL_TIMEOUT = 7 days;

    /// @notice Bornes des chaînes stockées (évite le gas griefing / bloat).
    uint256 public constant MAX_DESCRIPTION_LENGTH = 280;
    uint256 public constant MAX_URI_LENGTH = 512;
    uint256 public constant MAX_REASON_LENGTH = 280;

    // ------------------------------------------------------------------
    // Types
    // ------------------------------------------------------------------

    enum Status {
        Created, //   0 - mission créée et fonds déposés
        Accepted, //  1 - acceptée par le freelance
        Submitted, // 2 - travail soumis
        Disputed, //  3 - litige ouvert
        Completed, // 4 - paiement libéré au freelance (terminal)
        Refunded, //  5 - client remboursé (terminal)
        Cancelled //  6 - annulée avant acceptation (terminal)
    }

    struct Project {
        uint256 id;
        address payable client;
        address payable freelancer;
        uint256 amount;
        Status status;
        string description;
        string deliveryURI;
        uint256 createdAt;
        uint256 acceptedAt; // date d'acceptation (0 si non acceptée)
        uint256 submittedAt; // date de soumission (0 si non soumise)
        address disputedBy; // adresse qui a ouvert le litige (0x0 sinon)
    }

    // ------------------------------------------------------------------
    // État
    // ------------------------------------------------------------------

    /// @notice Arbitre désigné au déploiement (non modifiable).
    address public immutable arbitrator;

    /// @notice Nombre de missions créées (les ids commencent à 1).
    uint256 public projectCounter;

    /// @notice Somme des ETH réellement déposés pour les missions en cours.
    /// @dev Comptabilité interne : reste juste même si des ETH sont forcés
    ///      dans le contrat (selfdestruct, coinbase...).
    uint256 public totalEscrowed;

    mapping(uint256 => Project) private projects;
    mapping(address => uint256[]) private clientProjectIds;
    mapping(address => uint256[]) private freelancerProjectIds;

    // ------------------------------------------------------------------
    // Événements (traçabilité)
    // ------------------------------------------------------------------

    event ProjectCreated(
        uint256 indexed id,
        address indexed client,
        address indexed freelancer,
        uint256 amount,
        string description
    );
    event ProjectAccepted(uint256 indexed id, address indexed freelancer);
    event WorkSubmitted(uint256 indexed id, address indexed freelancer, string deliveryURI);
    event DisputeRaised(uint256 indexed id, address indexed by, string reason);
    event DisputeResolved(uint256 indexed id, address indexed arbitrator, bool freelancerPaid);
    event PaymentReleased(uint256 indexed id, address indexed freelancer, uint256 amount);
    event PaymentClaimed(uint256 indexed id, address indexed freelancer, uint256 amount);
    event ProjectRefunded(uint256 indexed id, address indexed client, uint256 amount);
    event ProjectCancelled(uint256 indexed id, address indexed client, uint256 amount);

    // ------------------------------------------------------------------
    // Modificateurs (permissions)
    // ------------------------------------------------------------------

    modifier projectExists(uint256 _id) {
        require(_id > 0 && _id <= projectCounter, "Project does not exist");
        _;
    }

    modifier onlyClient(uint256 _id) {
        require(msg.sender == projects[_id].client, "Only client");
        _;
    }

    modifier onlyFreelancer(uint256 _id) {
        require(msg.sender == projects[_id].freelancer, "Only designated freelancer");
        _;
    }

    modifier onlyArbitrator() {
        require(msg.sender == arbitrator, "Only arbitrator");
        _;
    }

    modifier inStatus(uint256 _id, Status _expected) {
        require(projects[_id].status == _expected, "Invalid status");
        _;
    }

    // ------------------------------------------------------------------
    // Construction
    // ------------------------------------------------------------------

    constructor(address _arbitrator) {
        require(_arbitrator != address(0), "Invalid arbitrator");
        arbitrator = _arbitrator;
    }

    /// @dev Le contrat n'accepte aucun ETH envoyé directement (pas de
    ///      receive/fallback) : les fonds entrent uniquement via createProject.

    // ------------------------------------------------------------------
    // Fonctions métier
    // ------------------------------------------------------------------

    /**
     * @notice Crée une mission et dépose le paiement (RM01, RM02, RM03).
     * @param _freelancer Adresse du freelance désigné.
     * @param _description Description courte (sans donnée personnelle).
     * @return id Identifiant de la mission.
     */
    function createProject(address payable _freelancer, string calldata _description)
        external
        payable
        returns (uint256 id)
    {
        require(msg.value > 0, "Amount must be greater than 0");
        require(_freelancer != address(0), "Invalid freelancer address");
        require(_freelancer != msg.sender, "Client cannot be freelancer");
        require(bytes(_description).length > 0, "Description required");
        require(bytes(_description).length <= MAX_DESCRIPTION_LENGTH, "Description too long");
        // Conflit d'intérêts : l'arbitre ne peut pas être partie à la mission.
        require(msg.sender != arbitrator && _freelancer != arbitrator, "Arbitrator cannot be a party");

        id = ++projectCounter;
        totalEscrowed += msg.value;

        projects[id] = Project({
            id: id,
            client: payable(msg.sender),
            freelancer: _freelancer,
            amount: msg.value,
            status: Status.Created,
            description: _description,
            deliveryURI: "",
            createdAt: block.timestamp,
            acceptedAt: 0,
            submittedAt: 0,
            disputedBy: address(0)
        });

        clientProjectIds[msg.sender].push(id);
        freelancerProjectIds[_freelancer].push(id);

        emit ProjectCreated(id, msg.sender, _freelancer, msg.value, _description);
    }

    /// @notice Le freelance désigné accepte la mission (RM04).
    function acceptProject(uint256 _id)
        external
        projectExists(_id)
        onlyFreelancer(_id)
        inStatus(_id, Status.Created)
    {
        projects[_id].status = Status.Accepted;
        projects[_id].acceptedAt = block.timestamp;
        emit ProjectAccepted(_id, msg.sender);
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
        // Checks-Effects-Interactions : état modifié AVANT le transfert.
        p.status = Status.Cancelled;
        totalEscrowed -= p.amount;
        emit ProjectCancelled(_id, p.client, p.amount);
        _transfer(p.client, p.amount);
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
        projects[_id].deliveryURI = _deliveryURI;
        projects[_id].status = Status.Submitted;
        projects[_id].submittedAt = block.timestamp;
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
        p.status = Status.Completed; // effet avant interaction
        totalEscrowed -= p.amount;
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

        require(bytes(_reason).length > 0, "Reason required");
        require(bytes(_reason).length <= MAX_REASON_LENGTH, "Reason too long");

        p.status = Status.Disputed;
        p.disputedBy = msg.sender;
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
        totalEscrowed -= p.amount;
        emit DisputeResolved(_id, msg.sender, _payFreelancer);

        if (_payFreelancer) {
            p.status = Status.Completed;
            emit PaymentReleased(_id, p.freelancer, p.amount);
            _transfer(p.freelancer, p.amount);
        } else {
            p.status = Status.Refunded;
            emit ProjectRefunded(_id, p.client, p.amount);
            _transfer(p.client, p.amount);
        }
    }

    // ------------------------------------------------------------------
    // Lecture
    // ------------------------------------------------------------------

    function getProject(uint256 _id) external view projectExists(_id) returns (Project memory) {
        return projects[_id];
    }

    function getProjectsByClient(address _client) external view returns (uint256[] memory) {
        return clientProjectIds[_client];
    }

    function getProjectsByFreelancer(address _freelancer) external view returns (uint256[] memory) {
        return freelancerProjectIds[_freelancer];
    }

    /// @notice Total des ETH réellement déposés pour les missions en cours.
    function totalLocked() external view returns (uint256) {
        return totalEscrowed;
    }

    /// @notice Délais configurés, exposés pour l'interface.
    function getTimeouts() external pure returns (uint256 submission, uint256 approval) {
        return (SUBMISSION_TIMEOUT, APPROVAL_TIMEOUT);
    }

    // ------------------------------------------------------------------
    // Interne
    // ------------------------------------------------------------------

    function _transfer(address payable _to, uint256 _amount) private {
        (bool ok, ) = _to.call{value: _amount}("");
        require(ok, "Transfer failed");
    }
}
