/**
 * @file use-telemetry.ts
 * @description Hook providing simulated real-time server telemetry indicators.
 */

'use client';

import { useState, useEffect } from 'react';

export interface TelemetryData {
  cpu: string;
  ram: string;
  docker: string;
  uptime: string;
  isPulsing: boolean;
}

export function useTelemetry(): TelemetryData {
  const [cpu, setCpu] = useState('12%');
  const [ram, setRam] = useState('3.2/8.0 GB');
  const [docker, setDocker] = useState('5/5');
  const [uptime, setUptime] = useState('14d 7h');
  const [isPulsing, setIsPulsing] = useState(false);

  useEffect(() => {
    const interval = setInterval(() => {
      const cpuVal = (Math.random() * 25 + 8).toFixed(0);
      const ramVal = (Math.random() * 0.8 + 3.1).toFixed(1);
      const dockerVal = Math.random() > 0.05 ? '5/5' : '4/5';

      setCpu(`${cpuVal}%`);
      setRam(`${ramVal}/8.0 GB`);
      setDocker(dockerVal);

      setIsPulsing(true);
      setTimeout(() => setIsPulsing(false), 300);
    }, 3000);

    let minutes = 14 * 24 * 60 + 7 * 60;
    const uptimeInterval = setInterval(() => {
      minutes++;
      const days = Math.floor(minutes / (24 * 60));
      const hours = Math.floor((minutes % (24 * 60)) / 60);
      setUptime(`${days}d ${hours}h`);
    }, 60000);

    return () => {
      clearInterval(interval);
      clearInterval(uptimeInterval);
    };
  }, []);

  return { cpu, ram, docker, uptime, isPulsing };
}
