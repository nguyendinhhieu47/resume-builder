/**
 * @file heartbeat-bar.tsx
 * @description Bare-Metal Heartbeat Bar showing live physical host telemetry.
 */

'use client';

import React from 'react';
import { useTelemetry } from '@/lib/use-telemetry';

export interface HeartbeatBarProps {
  className?: string;
}

export function HeartbeatBar({ className }: HeartbeatBarProps = {}) {
  const { cpu, ram, docker, uptime, isPulsing } = useTelemetry();

  return (
    <>
      <div className={className ? `heartbeat-bar ${className}` : 'heartbeat-bar'} id="heartbeat-bar">
        <div className="heartbeat-bar__segment">
          <span className="heartbeat-bar__pulse"></span>
          <span>SYS: ONLINE</span>
        </div>
        <div className="heartbeat-bar__segment">
          <span>
            CPU: <span id="hb-cpu">{cpu}</span>
          </span>
          <span>│</span>
          <span>
            RAM: <span id="hb-ram">{ram}</span>
          </span>
          <span>│</span>
          <span>
            DOCKER: <span id="hb-docker">{docker}</span>
          </span>
        </div>
        <div className="heartbeat-bar__segment">
          <span>
            UPTIME: <span id="hb-uptime">{uptime}</span>
          </span>
          <span>│</span>
          <span className="heartbeat-bar__signal">
            SSE{' '}
            <span
              id="hb-signal"
              style={{
                opacity: isPulsing ? 1 : 0.3,
                transition: 'opacity 0.2s ease',
              }}
            >
              ●
            </span>
          </span>
        </div>
      </div>
      <div className="heartbeat-spacer"></div>
    </>
  );
}
