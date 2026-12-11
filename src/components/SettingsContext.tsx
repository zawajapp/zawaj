'use client';
import { createContext, useContext } from 'react';
import { DEFAULT_SETTINGS, type PublicSettings } from '@/lib/settings/limits';
import { ruleParams } from '@/lib/settings/format';

const Settings = createContext<PublicSettings>(DEFAULT_SETTINGS);

/** The owner's current rule values, for texts that mention them. */
export function SettingsProvider({ settings, children }: { settings: PublicSettings; children: React.ReactNode }) {
  return <Settings.Provider value={settings}>{children}</Settings.Provider>;
}

export const useSettings = () => useContext(Settings);
export const useRuleParams = () => ruleParams(useContext(Settings));
