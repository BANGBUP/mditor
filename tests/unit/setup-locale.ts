import { setLocale } from '../../src/i18n'

// jsdom reports en-US; the suites assert Korean UI text unless they opt into English.
setLocale('ko')
