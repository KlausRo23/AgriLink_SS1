# AgriLink Data Dictionary

## Database Information

- **Database:** MongoDB
- **ORM:** Mongoose
- **Identifier:** `ObjectId`
- **Data Aliases:** Short aliases used for the schema field
- **Used in:** Main application module or feature

## Table Name: User

| Data Name | Data Alias | Data Type | Length | Used in |
|---|---|---|---:|---|
| User ID | `_id` | ObjectId | 24 | Authentication |
| Name | `name` | varchar |  - | Account Profile |
| Email | `email` | varchar |  - | Authentication |
| Password | `password` | varchar |  - | Authentication |
| Region | `region` | varchar | 30 | Crop Recommendations |
| Role | `role` | varchar | 20 | Authorization |
| Status | `status` | varchar | 20 | Account Management |
| Is Verified | `isVerified` | boolean | - | Authentication |
| Farm | `farm` | varchar | - | Farmer Profile |
| Reset Password Token | `resetPasswordToken` | varchar | - | Password Reset |
| Reset Password Expiry | `resetPasswordExpiresAt` | datetime | - | Password Reset |
| Verification Token | `verificationToken` | varchar | - | Account Verification |
| Verification Expiry | `verificationTokenExpiresAt` | datetime | - | Account Verification |
| Refresh Token | `refreshToken` | varchar | - | Authentication |

## Table Name: Farmer

| Data Name | Data Alias | Data Type | Length | Used in |
|---|---|---|---:|---|
| Farmer ID | `_id` | ObjectId | 24 | Farmer Profile |
| SSO User ID | `ssoUserId` | varchar | - | Authentication |
| Last Name | `lastName` | varchar | 30 | Farmer Profile |
| First Name | `firstName` | varchar | 30 | Farmer Profile |
| Middle Name | `middleName` | varchar | 30 | Farmer Profile |
| Suffix | `suffix` | varchar | 10 | Farmer Profile |
| Age | `age` | int | 2 | Farmer Profile |
| Profile Image | `profile` | varchar | - | Farmer Profile |
| Region | `region` | varchar | 30 | Farmer Profile |
| Bio | `bio` | varchar | 200 | Farmer Profile |
| Mobile Number | `mobileNumber` | varchar | 13 | Farmer Profile |
| Email | `email` | varchar | 100 | Farmer Profile |
| Facebook | `facebook` | varchar | 200 | Farmer Profile |
| Verification Status | `isVerified` | varchar | 10 | Verification |

## Table Name: Farm

| Data Name | Data Alias | Data Type | Length | Used in |
|---|---|---|---:|---|
| Farm ID | `_id` | ObjectId | 24 | Farm Profile |
| Farm Name | `farmName` | varchar | 30 | Farm Profile |
| Farm Photo | `farmPhoto` | varchar | - | Farm Profile |
| Location | `location` | varchar | 200 | Farm Profile |
| Delivery Mode | `deliveryMode` | varchar[] | - | Marketplace |
| Deliverable Regions | `deliverableRegions` | varchar[] | - | Marketplace |
| Started Farming | `startedFarming` | datetime | - | Farm Profile |
| Specialty | `specialty` | varchar[] | - | Farm Profile |
| Naturally Grown | `naturallyGrown` | boolean | - | Product Listing |
| Owner | `owner` | ObjectId | 24 | Farm Profile |
| Active Product | `activeProduct` | ObjectId | 24 | Marketplace |
| Review | `review` | ObjectId | 24 | Reviews |
| Verification Status | `isVerified` | varchar | 10 | Verification |
| Description | `description` | varchar | 200 | Farm Profile |

## Table Name: Crop

| Data Name | Data Alias | Data Type | Length | Used in |
|---|---|---|---:|---|
| Crop ID | `_id` | ObjectId | 24 | Crop Management |
| Crop Name | `name` | varchar | 30 | Crop Management |
| Image | `image` | varchar | - | Crop Management |
| Category | `category` | varchar | 20 | Crop Management |
| Status | `status` | varchar | 20 | Crop Management |
| Description | `description` | varchar | 300 | Crop Management |
| Field | `field` | varchar | 80 | Crop Management |
| Is Specialty | `isSpecialty` | boolean | - | Crop Management |
| Seedlings | `seedlings` | int | 7 | Crop Management |
| Is Organic | `isOrganic` | boolean | - | Crop Management |
| Date Planted | `datePlanted` | datetime | - | Crop Schedule |
| Harvest Date | `harvestDate` | datetime | - | Crop Schedule |
| Shelf Life Days | `shelfLifeDays` | int | 4 | Inventory |
| Sell Date | `sellDate` | datetime | - | Marketplace |
| Actual Harvest Date | `actualHarvestDate` | datetime | - | Crop Schedule |
| Actual Sell Date | `actualSellDate` | datetime | - | Marketplace |
| Schedule | `schedule` | ObjectId | 24 | Crop Schedule |
| Owner | `owner` | varchar | - | Crop Management |

## Table Name: Inventory

| Data Name | Data Alias | Data Type | Length | Used in |
|---|---|---|---:|---|
| Inventory ID | `_id` | ObjectId | 24 | Inventory |
| Name | `name` | varchar | 50 | Inventory |
| Category | `category` | varchar | 20 | Inventory |
| Description | `description` | varchar | 500 | Inventory |
| Notes | `notes` | varchar | 500 | Inventory |
| Image | `image` | varchar | - | Inventory |
| Icon | `icon` | varchar | 16 | Inventory |
| Quantity | `quantity` | decimal | - | Inventory |
| Unit | `unit` | varchar | 20 | Inventory |
| Date Received | `dateReceived` | datetime | - | Inventory |
| Harvest Date | `harvestDate` | datetime | - | Inventory |
| Expiration Date | `expirationDate` | datetime | - | Reminders |
| Source Type | `sourceType` | varchar | 10 | Inventory |
| Owner | `owner` | varchar | - | Inventory |
| Crop | `crop` | ObjectId | 24 | Inventory |

## Table Name: Schedule

| Data Name | Data Alias | Data Type | Length | Used in |
|---|---|---|---:|---|
| Schedule ID | `_id` | ObjectId | 24 | Crop Schedule |
| Crop | `crop` | ObjectId | 24 | Crop Schedule |
| Owner | `owner` | varchar | - | Crop Schedule |
| Date | `date` | datetime | - | Crop Schedule |
| Actions | `actions` | varchar[] | - | Crop Schedule |
| Note | `note` | varchar | 200 | Crop Schedule |
| Photo | `photo` | varchar | - | Crop Schedule |

## Table Name: Listing

| Data Name | Data Alias | Data Type | Length | Used in |
|---|---|---|---:|---|
| Listing ID | `_id` | ObjectId | 24 | Marketplace |
| Inventory | `inventory` | ObjectId | 24 | Marketplace |
| Crop | `crop` | ObjectId | 24 | Marketplace |
| Show Care Log | `showCareLog` | boolean | - | Marketplace |
| Name | `name` | varchar | 50 | Marketplace |
| Price | `price` | decimal | - | Marketplace |
| Stock | `stock` | decimal | - | Marketplace |
| Unit | `unit` | varchar | 20 | Marketplace |
| Description | `description` | varchar | 300 | Marketplace |
| Status | `status` | varchar | 20 | Listing Review |
| Review Note | `reviewNote` | varchar | 300 | Listing Review |
| Reviewed By | `reviewedBy` | varchar | - | Listing Review |
| Reviewed At | `reviewedAt` | datetime | - | Listing Review |
| Is Active | `isActive` | boolean | - | Marketplace |
| Owner | `owner` | varchar | - | Marketplace |

## Table Name: Order

| Data Name | Data Alias | Data Type | Length | Used in |
|---|---|---|---:|---|
| Order ID | `_id` | ObjectId | 24 | Orders |
| Customer | `customer` | ObjectId | 24 | Orders |
| Listing | `listingId` | ObjectId | 24 | Orders |
| Conversation | `conversation` | ObjectId | 24 | Orders |
| Status | `status` | varchar | 20 | Order Tracking |
| Order Date | `date` | datetime | - | Orders |
| Quantity | `quantity` | decimal | - | Orders |
| Completed At | `completedAt` | datetime | - | Order Tracking |
| Buyer Confirmed At | `buyerConfirmedAt` | datetime | - | Order Tracking |
| Cost | `cost` | decimal | - | Orders |

## Table Name: Inbox Conversation

| Data Name | Data Alias | Data Type | Length | Used in |
|---|---|---|---:|---|
| Conversation ID | `_id` | ObjectId | 24 | Inbox |
| Farmer ID | `farmerId` | varchar | - | Inbox |
| Buyer ID | `buyerId` | varchar | - | Inbox |
| Order | `orderId` | ObjectId | 24 | Inbox |
| Listing | `listingId` | ObjectId | 24 | Inbox |
| Listing Name | `listingName` | varchar | - | Inbox |
| Listing Price | `listingPrice` | decimal | - | Inbox |
| Quantity | `quantity` | decimal | - | Inbox |
| Unit | `unit` | varchar | 20 | Inbox |
| Subtotal | `subtotal` | decimal | - | Inbox |
| Buyer Name | `buyerName` | varchar | - | Inbox |
| Buyer Location | `buyerLocation` | varchar | - | Inbox |
| Buyer Business Name | `buyerBusinessName` | varchar | - | Inbox |
| Farmer Name | `farmerName` | varchar | - | Inbox |
| Farm Name | `farmName` | varchar | - | Inbox |
| Farm Location | `farmLocation` | varchar | - | Inbox |
| Delivery Method | `deliveryMethod` | varchar | - | Inbox |
| Requested Delivery Date | `requestedDeliveryDate` | varchar | - | Inbox |
| Request Note | `requestNote` | varchar | - | Inbox |
| Status | `status` | varchar | 20 | Inbox |
| Order Status | `orderStatus` | varchar | 20 | Order Tracking |
| Completed At | `completedAt` | datetime | - | Inbox |
| Buyer Confirmed At | `buyerConfirmedAt` | datetime | - | Inbox |
| Buyer Confirmed By | `buyerConfirmedBy` | varchar | - | Inbox |
| Stock Deduction Started At | `stockDeductionStartedAt` | datetime | - | Inventory |
| Stock Deducted At | `stockDeductedAt` | datetime | - | Inventory |
| Archived For | `archivedFor` | varchar[] | - | Inbox |
| Messages | `messages` | embedded[] | - | Inbox |

## Table Name: Message

| Data Name | Data Alias | Data Type | Length | Used in |
|---|---|---|---:|---|
| Message ID | `_id` | ObjectId | 24 | Inbox |
| Sender ID | `senderId` | varchar | - | Inbox |
| Text | `text` | varchar | 2000 | Inbox |
| Type | `type` | varchar | 20 | Inbox |

## Table Name: Notification

| Data Name | Data Alias | Data Type | Length | Used in |
|---|---|---|---:|---|
| Notification ID | `_id` | ObjectId | 24 | Notifications |
| Recipient | `recipient` | varchar | - | Notifications |
| Type | `type` | varchar | 30 | Notifications |
| Reference Model | `referenceModel` | varchar | 30 | Notifications |
| Reference ID | `referenceId` | ObjectId | 24 | Notifications |
| Event Key | `eventKey` | varchar | - | Notifications |
| Title | `title` | varchar | 120 | Notifications |
| Message | `message` | varchar | 500 | Notifications |
| Is Read | `isRead` | boolean | - | Notifications |

## Table Name: Settings

| Data Name | Data Alias | Data Type | Length | Used in |
|---|---|---|---:|---|
| Settings ID | `_id` | ObjectId | 24 | User Settings |
| Font Size | `fontSize` | varchar | 20 | User Settings |
| Theme | `theme` | varchar | 20 | User Settings |
| User | `user` | ObjectId | 24 | User Settings |

## Table Name: Verification

| Data Name | Data Alias | Data Type | Length | Used in |
|---|---|---|---:|---|
| Verification ID | `_id` | ObjectId | 24 | Verification |
| SSO User ID | `ssoUserId` | varchar | - | Verification |
| Last Name | `lastName` | varchar | 30 | Verification |
| First Name | `firstName` | varchar | 30 | Verification |
| Middle Name | `middleName` | varchar | 30 | Verification |
| Suffix | `suffix` | varchar | 10 | Verification |
| Age | `Age` | int | 2 | Verification |
| RSBSA Registration | `rsbsaRegistration` | varchar | - | Verification |
| Supporting Documents | `supportingDocuments` | varchar | - | Verification |
| Face Photo | `facePhoto` | varchar | - | Verification |
| Status | `status` | varchar | 20 | Verification |
| Reviewer User ID | `reviewedBy.userId` | varchar | - | Verification |
| Reviewer Name | `reviewedBy.name` | varchar | - | Verification |
| Reviewer Role | `reviewedBy.role` | varchar | 20 | Verification |
| Remarks | `remarks` | varchar | 200 | Verification |
| Review Date | `reviewAt` | datetime | - | Verification |

## Table Name: Archive

| Data Name | Data Alias | Data Type | Length | Used in |
|---|---|---|---:|---|
| Archive ID | `_id` | ObjectId | 24 | Archive |
| Item Type | `itemType` | varchar | 20 | Archive |
| Original ID | `originalId` | ObjectId | 24 | Archive |
| Snapshot | `snapshot` | mixed | - | Archive |
| Reason | `reason` | varchar | 200 | Archive |
| Owner | `owner` | varchar | - | Archive |

## Table Name: History

| Data Name | Data Alias | Data Type | Length | Used in |
|---|---|---|---:|---|
| History ID | `_id` | ObjectId | 24 | Activity History |
| Item Type | `itemType` | varchar | 20 | Activity History |
| Item ID | `itemId` | ObjectId | 24 | Activity History |
| Action | `action` | varchar | 20 | Activity History |
| Previous State | `previousState` | mixed | - | Activity History |
| New State | `newState` | mixed | - | Activity History |
| Owner | `owner` | varchar | - | Activity History |

## Table Name: Reminder

| Data Name | Data Alias | Data Type | Length | Used in |
|---|---|---|---:|---|
| Reminder ID | `_id` | ObjectId | 24 | Reminders |
| Inventory | `inventory` | ObjectId | 24 | Reminders |
| Set Day | `setDay` | datetime | - | Reminders |
| Stock Level | `stockLevel` | decimal | - | Reminders |

## Table Name: Log

| Data Name | Data Alias | Data Type | Length | Used in |
|---|---|---|---:|---|
| Log ID | `_id` | ObjectId | 24 | Activity Log |
| Date | `date` | datetime | - | Activity Log |
| Title | `title` | varchar | - | Activity Log |
| Description | `description` | varchar | - | Activity Log |
| Crop | `crop` | ObjectId | 24 | Activity Log |
| Owner | `owner` | ObjectId | 24 | Activity Log |
| Level | `level` | varchar | 20 | Activity Log |

## Table Name: Record

| Data Name | Data Alias | Data Type | Length | Used in |
|---|---|---|---:|---|
| Record ID | `_id` | ObjectId | 24 | Order Records |
| Record | `record` | ObjectId | 24 | Order Records |
| Reason | `reason` | varchar | 200 | Order Records |

## Enum Values

| Data Name | Values |
|---|---|
| User Role | `superadmin`, `farmer`, `buyer`, `user` |
| Account Status | `active`, `banned`, `restricted` |
| Region | `ncr`, `car`, `ilocos`, `cagayan-valley`, `central-luzon`, `calabarzon`, `mimaropa`, `bicol`, `western-visayas`, `central-visayas`, `eastern-visayas`, `zamboanga`, `northern-mindanao`, `davao`, `soccsksargen`, `caraga`, `barmm` |
| Verification Status | `False`, `Pending`, `Verified` |
| Delivery Mode | `deliver`, `3rd party service` |
| Crop Category | `Vegetable`, `Fruit` |
| Crop Status | `growing`, `fresh`, `expired`, `harvested` |
| Inventory Category | `crop`, `supply` |
| Inventory Unit | `kg`, `pieces`, `heads`, `sack`, `liters`, `bottles` |
| Inventory Source | `HARVEST`, `MANUAL` |
| Schedule Action | `watered`, `fertilized`, `pesticide`, `pruned` |
| Listing Status | `pending`, `approved`, `rejected`, `returned` |
| Listing Unit | `kg`, `sack`, `heads` |
| Order Status | `pending`, `confirmed`, `preparing`, `ready`, `delivering`, `delivered`, `completed`, `cancelled` |
| Conversation Status | `pending`, `active`, `declined` |
| Font Size | `small`, `default`, `large` |
| Theme | `light`, `dark` |
| Verification Application Status | `rejected`, `approved`, `pending` |
| Archive Item Type | `Crop`, `Inventory`, `Listing` |
| History Item Type | `Crop`, `Supply`, `Listing` |
