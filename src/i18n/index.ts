import type { Language } from '../domain/types';
import { en, type Messages } from './en';
import { hi } from './hi';
import { kn } from './kn';

export type { Messages } from './en';

export const MESSAGES: Readonly<Record<Language, Messages>> = { en, hi, kn };

export function messagesFor(language: Language): Messages {
  return MESSAGES[language];
}
