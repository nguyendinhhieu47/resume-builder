/**
 * @file pdf-primitives.tsx
 * @description Pure builder functions returning concrete Forme `<View>` / `<Text>` primitives
 * for all 11 section heading styles, bullet lists, skill pill badges, and timeline rails.
 * Invoked as plain functions (not JSX wrappers) so `collectFormeSourceMap` tags every node.
 */

import React from 'react';
import { View, Text } from '@formepdf/react';
import { isLightHex, type TemplateHeadingStyle } from './template-specs';

export interface SectionHeadingProps {
  title: string;
  tpl: string;
  isTwoCol: boolean;
  secFs: number;
  secRule: string;
  secTitleInk: string;
  headingStyle?: TemplateHeadingStyle;
  sectionIndex?: number;
  accentSoft?: string;
  pillBg?: string;
  pillInk?: string;
  isCompact?: boolean;
  insideCard?: boolean;
}

export function SectionHeading({
  title,
  tpl,
  isTwoCol,
  secFs,
  secRule,
  secTitleInk,
  headingStyle = 'underline',
  sectionIndex = 1,
  pillBg = '#f4f4f5',
  pillInk = '#111827',
  isCompact = false,
  insideCard = false,
}: SectionHeadingProps): React.ReactElement {
  const topMargin = insideCard ? 0 : isCompact ? 6 : 9;
  const formatted = (
    headingStyle === 'terminal' || tpl === 'terminal-noir' ? `## ${title}` : title
  ).toUpperCase();

  if (headingStyle === 'solid-bar') {
    const barBg = secTitleInk;
    const textInk = isLightHex(barBg) ? '#09090b' : '#ffffff';
    return (
      <View
        wrap={false}
        style={{
          marginTop: topMargin,
          marginBottom: 0,
          backgroundColor: barBg,
          paddingHorizontal: 7,
          paddingVertical: 3.5,
        }}
      >
        <Text
          style={{
            fontSize: secFs - 0.5,
            fontWeight: 'bold',
            color: textInk,
            letterSpacing: 0.7,
          }}
        >
          {formatted}
        </Text>
      </View>
    );
  }

  if (headingStyle === 'card-legend') {
    const badgeInk = isLightHex(secRule) ? secTitleInk : '#ffffff';
    return (
      <View wrap={false} style={{ flexDirection: 'row', marginBottom: 5 }}>
        <View
          style={{
            backgroundColor: isLightHex(secRule) ? pillBg : secTitleInk,
            paddingHorizontal: 7,
            paddingVertical: 2,
            borderRadius: 3,
          }}
        >
          <Text
            style={{
              fontSize: secFs - 0.5,
              fontWeight: 'bold',
              color: isLightHex(secRule) ? secTitleInk : badgeInk,
              letterSpacing: 0.5,
            }}
          >
            {formatted}
          </Text>
        </View>
      </View>
    );
  }

  if (headingStyle === 'pill-badge') {
    return (
      <View wrap={false} style={{ flexDirection: 'row', marginTop: topMargin, marginBottom: 5 }}>
        <View
          style={{
            backgroundColor: pillBg,
            paddingHorizontal: 8,
            paddingVertical: 2.5,
            borderRadius: 99,
          }}
        >
          <Text
            style={{
              fontSize: secFs - 0.5,
              fontWeight: 'bold',
              color: pillInk,
              letterSpacing: 0.5,
            }}
          >
            {formatted}
          </Text>
        </View>
      </View>
    );
  }

  if (headingStyle === 'left-bar') {
    return (
      <View
        wrap={false}
        style={{
          marginTop: topMargin,
          marginBottom: 5,
          borderLeftWidth: 2.5,
          borderColor: secTitleInk,
          paddingLeft: 6,
        }}
      >
        <Text
          style={{
            fontSize: secFs,
            fontWeight: 'bold',
            color: secTitleInk,
            letterSpacing: 0.5,
          }}
        >
          {formatted}
        </Text>
      </View>
    );
  }

  if (headingStyle === 'numbered') {
    const prefix = `${String(sectionIndex).padStart(2, '0')} / `;
    return (
      <View
        wrap={false}
        style={{
          marginTop: topMargin,
          marginBottom: 5,
          paddingBottom: 2,
          borderBottomWidth: 1,
          borderColor: secRule,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <Text style={{ fontSize: secFs, fontWeight: 'bold', color: secTitleInk }}>{prefix}</Text>
        <Text
          style={{
            fontSize: secFs,
            fontWeight: 'bold',
            color: pillInk,
            letterSpacing: 0.6,
          }}
        >
          {formatted}
        </Text>
      </View>
    );
  }

  if (headingStyle === 'double-underline') {
    return (
      <View wrap={false} style={{ marginTop: topMargin, marginBottom: 5 }}>
        <View style={{ paddingBottom: 2, borderBottomWidth: 1.4, borderColor: secRule }}>
          <Text
            style={{
              fontSize: secFs,
              fontWeight: 'bold',
              color: secTitleInk,
              letterSpacing: 0.7,
            }}
          >
            {formatted}
          </Text>
        </View>
        <View style={{ marginTop: 1.5, borderBottomWidth: 0.5, borderColor: secRule }} />
      </View>
    );
  }

  if (headingStyle === 'centered-rule') {
    return (
      <View
        wrap={false}
        style={{
          marginTop: topMargin,
          marginBottom: 5,
          paddingBottom: 2,
          borderBottomWidth: 0.9,
          borderColor: secRule,
        }}
      >
        <Text
          style={{
            fontSize: secFs,
            fontWeight: 'bold',
            color: secTitleInk,
            letterSpacing: 0.8,
            textAlign: 'center',
          }}
        >
          {formatted}
        </Text>
      </View>
    );
  }

  if (headingStyle === 'top-rule') {
    return (
      <View
        wrap={false}
        style={{
          marginTop: topMargin,
          marginBottom: 5,
          paddingTop: 4,
          borderTopWidth: 1,
          borderColor: secRule,
        }}
      >
        <Text
          style={{
            fontSize: secFs,
            fontWeight: 'bold',
            color: secTitleInk,
            letterSpacing: 0.5,
          }}
        >
          {formatted}
        </Text>
      </View>
    );
  }

  if (headingStyle === 'clean') {
    return (
      <View wrap={false} style={{ marginTop: topMargin, marginBottom: 4 }}>
        <Text
          style={{
            fontSize: secFs,
            fontWeight: 'bold',
            color: secTitleInk,
            letterSpacing: 0.7,
          }}
        >
          {formatted}
        </Text>
      </View>
    );
  }

  return (
    <View
      wrap={false}
      style={{
        marginTop: topMargin,
        marginBottom: 5,
        paddingBottom: 2,
        borderBottomWidth: tpl === 'tech-minimal' || isTwoCol ? 1.2 : 0.8,
        borderColor: secRule,
      }}
    >
      <Text
        style={{
          fontSize: secFs,
          fontWeight: 'bold',
          color: secTitleInk,
          letterSpacing: 0.5,
          textAlign: tpl === 'executive-serif' ? 'center' : 'left',
        }}
      >
        {formatted}
      </Text>
    </View>
  );
}

export interface BulletRowsProps {
  items?: string[];
  subFs: number;
  lineH: number;
  bodyInk: string;
}

export function BulletRows({ items, subFs, lineH, bodyInk }: BulletRowsProps) {
  const clean = (items || []).filter((b) => b && b.trim().length > 0);
  if (clean.length === 0) return null;
  return (
    <View style={{ marginTop: 2, gap: 2 }}>
      {clean.map((b, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 5, paddingLeft: 4 }}>
          <Text style={{ fontSize: subFs, color: bodyInk }}>•</Text>
          <Text
            style={{
              flex: 1,
              fontSize: subFs,
              lineHeight: lineH,
              color: bodyInk,
              textAlign: 'justify',
            }}
          >
            {b}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function renderSkillPills({
  items,
  subFs,
  bg,
  ink,
}: {
  items: string[];
  subFs: number;
  bg: string;
  ink: string;
}): React.ReactElement {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 3, marginTop: 2 }}>
      {items.map((kw, idx) => (
        <View
          key={`${kw}-${idx}`}
          style={{
            backgroundColor: bg,
            paddingHorizontal: 5.5,
            paddingVertical: 1.5,
            borderRadius: 99,
          }}
        >
          <Text style={{ fontSize: Math.max(7.5, subFs - 0.8), color: ink }}>{kw}</Text>
        </View>
      ))}
    </View>
  );
}

export function renderTimelineEntry({
  children,
  accent,
  marginBottom,
}: {
  children: React.ReactElement;
  accent: string;
  marginBottom: number;
}): React.ReactElement {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'stretch',
        marginBottom,
      }}
    >
      <View style={{ width: 11, alignItems: 'center' }}>
        <View
          style={{
            width: 5,
            height: 5,
            borderRadius: 99,
            backgroundColor: accent,
            marginTop: 3.5,
          }}
        />
        <View
          style={{
            width: 1,
            flex: 1,
            backgroundColor: accent,
            marginTop: 2,
          }}
        />
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}
