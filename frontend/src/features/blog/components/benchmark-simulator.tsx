'use client';

import React, { useState } from 'react';
import { CrosshairCard } from '@/components';

export function BenchmarkSimulator() {
  const [throughput, setThroughput] = useState(45000);

  const loadFactor = throughput / 100000;

  // Kafka calculation
  const kafkaP50 = (1.2 + loadFactor * 2.8).toFixed(1);
  const kafkaP99 = (6.5 + Math.pow(loadFactor, 1.8) * 82.0).toFixed(1);
  const kafkaMem = Math.round(1100 + loadFactor * 520);
  const kafkaBarWidth = Math.min(100, Math.round(loadFactor * 100));

  // Redpanda calculation
  const rpP50 = (0.3 + loadFactor * 0.4).toFixed(1);
  const rpP99 = (1.1 + loadFactor * 1.3).toFixed(1);
  const rpMem = Math.round(52 + loadFactor * 28);
  const rpBarWidth = Math.min(100, Math.round(loadFactor * 100 * 0.35 + 5));

  return (
    <section className="section section--crosshaired benchmark-section" id="benchmark">
      <div className="section-bar">
        <div className="section-bar__left">
          <span className="section-bar__number">03</span>
          <span className="section-bar__divider">/</span>
          <span>LIVE ARCHITECTURE BENCHMARK (INTERACTIVE)</span>
        </div>
        <div className="section-bar__right">
          <span>HARDWARE-CONSTRAINED COMPARATOR · 8GB BARE-METAL</span>
        </div>
      </div>

      <div className="container" style={{ paddingTop: 'var(--p-sp-32)', paddingBottom: 'var(--p-sp-32)' }}>
        <div className="benchmark-panel">
          {/* Slider Control */}
          <div className="benchmark-controls">
            <div className="benchmark-slider-wrap">
              <span
                style={{
                  fontFamily: 'var(--p-font-mono)',
                  fontSize: 'var(--p-fs-xs)',
                  letterSpacing: 'var(--p-ls-caps)',
                  textTransform: 'uppercase',
                  color: 'var(--text-tertiary)',
                  whiteSpace: 'nowrap',
                }}
              >
                INGESTION THROUGHPUT:
              </span>
              <input
                type="range"
                min="5000"
                max="100000"
                step="5000"
                value={throughput}
                onChange={(e) => setThroughput(parseInt(e.target.value, 10))}
                className="benchmark-slider"
                id="benchmark-slider"
              />
              <span className="benchmark-value" id="benchmark-slider-val">
                {throughput.toLocaleString('en-US')} msg/s
              </span>
            </div>
            <div style={{ fontFamily: 'var(--p-font-mono)', fontSize: '11px', color: 'var(--text-tertiary)' }}>
              HOST: INTEL i5 · 8GB DDR4 · UBUNTU SERVER 24.04
            </div>
          </div>

          {/* Comparison Grid */}
          <div className="benchmark-grid">
            {/* Architecture A: Apache Kafka */}
            <CrosshairCard
              title="ARCHITECTURE_A // BASELINE"
              subtitle="JVM 21 + OS PAGECACHE"
              variant="default"
              headerAction={<span className="badge badge--neutral">LEGACY STACK</span>}
            >
              <h4 className="benchmark-col__title" style={{ marginTop: 0 }}>Apache Kafka 3.7</h4>

              <div className="benchmark-metric-row">
                <span style={{ color: 'var(--text-secondary)' }}>RAM FOOTPRINT</span>
                <span className="benchmark-metric-val" id="kafka-mem">
                  {kafkaMem.toLocaleString('en-US')} MB
                </span>
              </div>

              <div className="benchmark-metric-row">
                <span style={{ color: 'var(--text-secondary)' }}>LATENCY (p50)</span>
                <span className="benchmark-metric-val" id="kafka-p50">
                  {kafkaP50} ms
                </span>
              </div>

              <div className="benchmark-metric-row">
                <span style={{ color: 'var(--text-secondary)' }}>LATENCY (p99)</span>
                <span className="benchmark-metric-val" id="kafka-p99" style={{ color: '#E53E3E' }}>
                  {kafkaP99} ms
                </span>
              </div>

              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontFamily: 'var(--p-font-mono)',
                    fontSize: '10px',
                    color: 'var(--text-tertiary)',
                    marginBottom: '4px',
                  }}
                >
                  <span>PAGECACHE DIRTY THROTTLE PRESSURE</span>
                  <span>HIGH SPIKE RISK</span>
                </div>
                <div className="benchmark-bar-track">
                  <div
                    className="benchmark-bar-fill"
                    id="kafka-bar"
                    style={{ width: `${kafkaBarWidth}%`, backgroundColor: '#E53E3E' }}
                  ></div>
                </div>
              </div>
            </CrosshairCard>

            {/* Architecture B: Redpanda (Selected in this project) */}
            <CrosshairCard
              title="ARCHITECTURE_B // BARE-METAL"
              subtitle="C++ SEASTAR + io_uring KERNEL BYPASS"
              variant="accent"
              headerAction={<span className="badge badge--emerald">ACTIVE_SYSTEM</span>}
            >
              <h4 className="benchmark-col__title" style={{ marginTop: 0, color: 'var(--signal-accent)' }}>
                Redpanda v24.1
              </h4>

              <div className="benchmark-metric-row">
                <span style={{ color: 'var(--text-secondary)' }}>RAM FOOTPRINT</span>
                <span className="benchmark-metric-val benchmark-metric-val--signal" id="rp-mem">
                  {rpMem} MB
                </span>
              </div>

              <div className="benchmark-metric-row">
                <span style={{ color: 'var(--text-secondary)' }}>LATENCY (p50)</span>
                <span className="benchmark-metric-val benchmark-metric-val--signal" id="rp-p50">
                  {rpP50} ms
                </span>
              </div>

              <div className="benchmark-metric-row">
                <span style={{ color: 'var(--text-secondary)' }}>LATENCY (p99)</span>
                <span className="benchmark-metric-val benchmark-metric-val--signal" id="rp-p99">
                  {rpP99} ms
                </span>
              </div>

              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontFamily: 'var(--p-font-mono)',
                    fontSize: '10px',
                    color: 'var(--signal-accent)',
                    marginBottom: '4px',
                  }}
                >
                  <span>O_DIRECT BYPASS STABILITY</span>
                  <span>95.2% MEMORY SAVINGS</span>
                </div>
                <div className="benchmark-bar-track">
                  <div
                    className="benchmark-bar-fill benchmark-bar-fill--signal"
                    id="rp-bar"
                    style={{ width: `${rpBarWidth}%` }}
                  ></div>
                </div>
              </div>
            </CrosshairCard>
          </div>
        </div>
      </div>
    </section>
  );
};
