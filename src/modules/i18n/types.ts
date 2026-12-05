// Copyright (c) 2026 christianvanin
// Licensed under the GNU GPLv3 (see LICENSE).

import type { en } from "./locales/en";

export type TranslationSchema = typeof en;

export type NestedKeyOf<ObjectType extends object> = {
  [Key in keyof ObjectType & (string | number)]: ObjectType[Key] extends object
    ? `${Key}.${NestedKeyOf<ObjectType[Key]>}`
    : `${Key}`;
}[keyof ObjectType & (string | number)];

export type TranslationKey = NestedKeyOf<TranslationSchema>;

export type TranslationParams = Record<string, string | number>;

