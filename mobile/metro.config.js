const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");
const config = getDefaultConfig(__dirname);
// The web app and this app share types and model math.
config.watchFolders = [path.resolve(__dirname, "../shared")];
module.exports = config;
