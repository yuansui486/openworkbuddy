// @ts-check
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 开发者猫叔 (DeveloperCatUncle)
'use strict';

// Generate a reviewable brief in the browser; sending remains a visitor action.
(() => {
  const form = document.querySelector('#enterprise-evaluation');
  const result = document.querySelector('#evaluation-result');
  const brief = document.querySelector('#evaluation-brief');
  const heading = document.querySelector('#evaluation-result-title');
  const email = document.querySelector('#evaluation-email');
  const copy = document.querySelector('#evaluation-copy');
  const deployment = document.querySelector('#evaluation-deployment');
  const scale = document.querySelector('#evaluation-scale');
  if (!(form instanceof HTMLFormElement) || !(result instanceof HTMLElement) ||
      !(brief instanceof HTMLElement) || !(heading instanceof HTMLElement) ||
      !(email instanceof HTMLAnchorElement) || !(copy instanceof HTMLButtonElement) ||
      !(scale instanceof HTMLInputElement)) return;

  /** @param {string} name */
  const value = (name) => {
    const field = form.querySelector('[name="' + name + '"]');
    return field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement ? field.value.trim() : '';
  };
  const query = new URLSearchParams(location.search);
  const options = Array.from(form.querySelectorAll('input[name="purpose"]'))
    .filter((input) => input instanceof HTMLInputElement);
  const requested = options.find((input) => input.value === query.get('purpose'));
  if (requested) requested.checked = true;
  const scenario = () => {
    switch (options.find((item) => item.checked)?.value) {
      case 'saas': return ['SaaS / 再分发', '例如：首批 10 个租户，预计 200 名使用者', '托管与再分发权、租户范围和品牌许可', '例如：自有云托管，客户按租户登录，需要自有品牌', '请说明租户扩容、对外服务及品牌使用的约定。'];
      case 'delivery': return ['给客户交付 / 产品集成', '例如：首期交付 2 家客户，各 1 套', '客户部署数量、二次开发和软件交付范围', '例如：两家客户内网各一套，一家需要镜像，另一家还要源码', '请区分安装包与源码交付，说明新增客户的计费方式和客户升级权。'];
      default: return ['团队内部使用', '例如：先给 5 人试跑，后续团队约 30 人', '内部席位、部署范围与授权期限', '例如：部署到公司内网，使用已有模型，由本公司维护', '请说明试点转正式使用的条件，以及后续增加席位的费用。'];
    }
  };
  const updatePurpose = () => {
    result.hidden = true;
    scale.placeholder = scenario()[1];
    if (deployment instanceof HTMLTextAreaElement) deployment.placeholder = scenario()[3];
  };
  updatePurpose();
  form.addEventListener('input', () => { result.hidden = true; });
  form.addEventListener('change', updatePurpose);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const fields = ['task', 'audience', 'scale', 'timeline'];
    const empty = fields.find((name) => !value(name));
    if (empty) {
      const field = form.querySelector('[name="' + empty + '"]');
      if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
        field.value = '';
        field.reportValidity();
      }
      return;
    }
    const [purpose, , scope, , question] = scenario();
    const requirements = value('deployment');
    const source = new URLSearchParams(location.search).get('from');
    const sourceNames = { 'enterprise-ai-system': '企业 AI 系统选型指南', company: '艾景特工作官网', github: 'GitHub 项目介绍', license: '商业授权页', video: '视频演示', homepage: '产品首页', enterprise: '企业方案', 'trial-guide': '项目试用与验收说明' };
    const sourceLabel = source && Object.prototype.hasOwnProperty.call(sourceNames, source)
      ? sourceNames[/** @type {keyof typeof sourceNames} */ (source)] : '';
    const text = [
      'Aijentra Work 商业授权与企业评估',
      '用途：' + purpose,
      '',
      '1. 要跑什么任务：\n' + value('task'),
      '2. 给谁用：' + value('audience'),
      '3. 大约多少人或客户：' + value('scale'),
      '4. 什么时候要用：' + value('timeline'),
      ...(requirements ? ['5. 部署与交付要求：' + requirements] : []),
      '',
      '请确认' + scope + '，分列软件许可、可选实施维护与模型费用。',
      question,
      ...(sourceLabel ? ['来源：' + sourceLabel] : []),
    ].join('\n');
    brief.textContent = text;
    copy.textContent = '复制需求到微信';
    email.href = 'mailto:contact@aijentra.com?subject=' + encodeURIComponent('Aijentra Work 企业评估｜' + purpose) + '&body=' + encodeURIComponent(text);
    result.hidden = false;
    heading.focus();
  });
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(brief.textContent || '');
      copy.textContent = '已复制，添加 agi_smith 后粘贴发送';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(brief);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      copy.textContent = '请复制已选中的需求，发到微信 agi_smith';
    }
  });
})();
