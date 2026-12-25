import { loadLanguage } from '../src';

// createI18n('zh-Hans') 是同步的，先加载中文词表。
await loadLanguage('zh-Hans');
