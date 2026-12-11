const fs = require("fs");
const path = require("path");
const { createImageUpload } = require("./imageUploads");

// Client logos and screenshots for SMO reports (models/SmoReport.js). Random
// 128-bit names in a folder served by the /uploads static route (Server.js).
const SMO_DIR = path.join(__dirname, "../uploads/smo-reports");
const MAX_PER_REQUEST = 10;

const images = createImageUpload({ dir: SMO_DIR, field: "images", maxFiles: MAX_PER_REQUEST, noun: "image" });

const smoImagePath = (name) => path.join(SMO_DIR, path.basename(String(name || "")));
const smoImageExists = (name) => Boolean(name) && fs.existsSync(smoImagePath(name));

module.exports = {
  SMO_DIR,
  receiveSmoImages: images.receive,
  normalizeSmoImage: images.normalize,
  removeSmoImage: images.removeFile,
  smoImagePath,
  smoImageExists,
};
