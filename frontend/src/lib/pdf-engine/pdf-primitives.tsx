import React from 'react';
import { View, Text } from '@formepdf/react';

export interface SectionHeadingProps {
  title: string;
  tpl: string;
  isTwoCol: boolean;
  secFs: number;
  secRule: string;
  secTitleInk: string;
}

export function SectionHeading({
  title,
  tpl,
  isTwoCol,
  secFs,
  secRule,
  secTitleInk,
}: SectionHeadingProps) {
  return (
    <View
      wrap={false}
      style={{
        marginTop: tpl === 'compact-dense' ? 7 : 10,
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
        {(tpl === 'terminal-noir' ? `## ${title}` : title).toUpperCase()}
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
