import React from 'react';
import { defineExtension, type ExtensionDashboardProps, type ExtensionWindowProps } from '@grove/sdk';
import { DuckHuntView } from './DuckHuntView';

export default defineExtension({
  id: 'duck-hunt',
  DashboardView: ({ host }: ExtensionDashboardProps) => (
    <div className="flex h-full w-full items-center justify-center p-4">
      <DuckHuntView onClose={() => void host.closeCurrentWindow()} />
    </div>
  ),
  windows: {
    'duck-hunt': ({ host }: ExtensionWindowProps) => (
      <div className="flex h-full w-full items-center justify-center p-4">
        <DuckHuntView onClose={() => void host.closeCurrentWindow()} />
      </div>
    ),
  },
});
