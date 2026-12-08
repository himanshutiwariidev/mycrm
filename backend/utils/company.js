const fs = require("fs");
const path = require("path");

// Company letterhead details shared by the salary slip and HR letters.
const COMPANY = {
  name: "Bharat Bizmart",
  legalName: "Cybertricks Media Pvt. Ltd.",
  unit: "(A Unit of Cybertricks Media Pvt. Ltd.)",
  addressLines: [
    "201/7, 2nd Floor, Dimension Tower, Vardhman Market,",
    "West Enclave, Pitampura, Delhi – 110034",
  ],
  address: "201/7, 2nd Floor, Dimension Tower, Vardhman Market, West Enclave, Pitampura, Delhi – 110034 (West Enclave Metro Station)",
  website: "www.bharatbizmart.com",
  email: "info@bharatbizmart.com",
  phone: "011-43560253",
};
COMPANY.contact = `${COMPANY.website}  |  ${COMPANY.email}  |  ${COMPANY.phone}`;

/** First existing file among backend/assets/<name> and the frontend copy. */
function companyAsset(name, frontendName = name) {
  return [
    path.join(__dirname, "../assets", name),
    path.join(__dirname, "../../frontend/src/assets", frontendName),
  ].find((p) => fs.existsSync(p)) || null;
}

const LOGOS = {
  bharatBizmart: () => companyAsset("bharatbizmart-logo.png", "logo.png"),
  cybertricks: () => companyAsset("cybertricks-logo.png", "cybertrick.png"),
  // Authorised signatory's signature (transparent PNG) for HR letters.
  signature: () => companyAsset("authorised-signature.png"),
  brands: () => ["the-times-of-msme", "the-k12-times", "gen-next-films", "my-filmy-story"]
    .map((n) => companyAsset(`brands/${n}.png`))
    .filter(Boolean),
};

module.exports = { COMPANY, LOGOS, companyAsset };
