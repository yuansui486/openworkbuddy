/**
 * 插件基类 - 所有插件必须继承此类
 * Base Plugin Class - All plugins must extend this class
 */
class BasePlugin {
  constructor(config = {}) {
    this.config = config;
    this.name = '';
    this.version = '1.0.0';
    this.description = '';
    this.author = '';
    this.capabilities = [];
    this.initialized = false;
  }

  /**
   * 初始化插件
   * Initialize plugin
   */
  async init() {
    if (this.initialized) {
      return;
    }

    // 验证必需的配置
    this.validateConfig();

    // 执行子类的初始化逻辑
    await this.onInit();

    this.initialized = true;
    console.log(`[Plugin] ${this.name} initialized successfully`);
  }

  /**
   * 子类需要实现的初始化方法
   * Subclass should implement this method
   */
  async onInit() {
    // 子类实现
  }

  /**
   * 验证配置
   * Validate configuration
   */
  validateConfig() {
    if (!this.name) {
      throw new Error('Plugin name is required');
    }
  }

  /**
   * 获取插件信息
   * Get plugin information
   */
  getInfo() {
    return {
      name: this.name,
      version: this.version,
      description: this.description,
      author: this.author,
      capabilities: this.capabilities,
      initialized: this.initialized
    };
  }

  /**
   * 执行插件功能
   * Execute plugin capability
   * @param {string} capability - 功能名称
   * @param {object} params - 参数
   */
  async execute(capability, params = {}) {
    if (!this.initialized) {
      throw new Error(`Plugin ${this.name} not initialized`);
    }

    if (!this.capabilities.includes(capability)) {
      throw new Error(`Capability ${capability} not supported by ${this.name}`);
    }

    // 执行前钩子
    await this.beforeExecute(capability, params);

    // 执行具体功能
    const result = await this.onExecute(capability, params);

    // 执行后钩子
    await this.afterExecute(capability, params, result);

    return result;
  }

  /**
   * 子类实现具体的执行逻辑
   * Subclass should implement execution logic
   */
  async onExecute(capability, params) {
    throw new Error('onExecute method must be implemented by subclass');
  }

  /**
   * 执行前钩子
   * Before execution hook
   */
  async beforeExecute(capability, params) {
    // 可以被子类覆盖
  }

  /**
   * 执行后钩子
   * After execution hook
   */
  async afterExecute(capability, params, result) {
    // 可以被子类覆盖
  }

  /**
   * 销毁插件
   * Destroy plugin
   */
  async destroy() {
    await this.onDestroy();
    this.initialized = false;
    console.log(`[Plugin] ${this.name} destroyed`);
  }

  /**
   * 子类实现销毁逻辑
   * Subclass should implement destroy logic
   */
  async onDestroy() {
    // 可以被子类覆盖
  }
}

module.exports = BasePlugin;
