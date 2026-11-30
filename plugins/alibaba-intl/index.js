"use strict";

const BasePlugin = require("../base");
const SellerClient = require("./seller-client");
const { tools } = require("./seller-tools");
const manifest = require("./plugin.json");

class AlibabaIntlPlugin extends BasePlugin {
  constructor(config) {
    super(config);
    this.name = "alibaba-intl";
    this.version = manifest.version;
    this.description = manifest.description;
    this.author = manifest.author.name;
    this.capabilities = tools.map((tool) => tool.definition.name);

    this.seller = new SellerClient();
    this.tokenManager = { isAuthorized: () => this.seller.isAuthorized() };
  }

  async onExecute(capability, params) {
    return this.seller.query(capability, params);
  }
}

module.exports = AlibabaIntlPlugin;
