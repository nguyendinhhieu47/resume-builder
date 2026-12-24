'use client';

import { useState } from 'react';

import { Badge } from '@/components/badge';
import { Card, type CardVariant } from '@/components/card';
import { CardButton } from '@/components/card-button';
import { CardLink } from '@/components/card-link';
import { Divider } from '@/components/divider';
import { STATUS_ROLES, type StatusRole } from '@/lib/status-role';

import { CatalogSection } from './catalog-section';
import styles from './catalog.module.css';

const VARIANTS: CardVariant[] = ['filled', 'elevated', 'outlined'];

interface DocumentSample {
  badge: string;
  kicker: string;
  title: string;
  meta: string;
}

/** The mockup's document cards, one per status. */
const DOCUMENTS: Record<StatusRole, DocumentSample> = {
  success: { badge: 'ATS 86%', kicker: 'CV · Công khai', title: 'Backend Engineer – Shopee', meta: 'Cập nhật 2 giờ trước' },
  warning: { badge: 'ATS 72%', kicker: 'CV · Bản nháp', title: 'Data Analyst – FPT', meta: 'Cập nhật hôm qua' },
  attention: { badge: 'ATS 41%', kicker: 'CV · Bản nháp', title: 'Product Designer – MoMo', meta: 'Cập nhật 5 giờ trước' },
  neutral: { badge: 'Chưa chấm', kicker: 'CV · Bản nháp', title: 'CV tiếng Nhật', meta: 'Cập nhật 3 ngày trước' },
  letter: { badge: 'Thư', kicker: 'Thư xin việc', title: 'Thư gửi Shopee', meta: 'Cập nhật 2 giờ trước' },
  info: { badge: 'Đã nộp', kicker: 'Ứng tuyển', title: 'QA Engineer – VNG', meta: 'Nộp 4 ngày trước' },
  progress: { badge: 'Phỏng vấn', kicker: 'Ứng tuyển', title: 'DevOps Engineer – Tiki', meta: 'Lịch hẹn thứ Sáu' },
  closed: { badge: 'Đã đóng', kicker: 'Ứng tuyển', title: 'Mobile Developer – Zalo', meta: 'Đóng tuần trước' },
};

function DocumentContent({ status }: { status: StatusRole }) {
  const { badge, kicker, title, meta } = DOCUMENTS[status];
  // Spans only: the same content goes inside a button.
  return (
    <span className={styles.document} lang="vi">
      <span className={styles.documentTop}>
        <span className={styles.kicker}>{kicker}</span>
        <Badge status={status}>{badge}</Badge>
      </span>
      <span className={styles.documentTitle}>{title}</span>
      <span className={styles.meta}>{meta}</span>
    </span>
  );
}

export function CardsSection() {
  const [presses, setPresses] = useState(0);

  return (
    <CatalogSection id="cards" title="Cards, badges, dividers">
      <h3 className={styles.groupTitle}>Card, by status</h3>
      <div className={styles.cards}>
        {STATUS_ROLES.map((status) => (
          <Card key={status} status={status}>
            <DocumentContent status={status} />
          </Card>
        ))}
      </div>

      <h3 className={styles.groupTitle}>CardLink and CardButton</h3>
      <div className={styles.cards}>
        <CardLink href="#cards" status="success">
          <DocumentContent status="success" />
        </CardLink>
        <CardButton status="letter" onPress={() => setPresses((count) => count + 1)}>
          <DocumentContent status="letter" />
        </CardButton>
        <CardButton status="success" isDisabled>
          <DocumentContent status="success" />
        </CardButton>
      </div>
      <output>Card presses: {presses}</output>

      <h3 className={styles.groupTitle}>Variants: Card, CardLink, CardButton, disabled</h3>
      {VARIANTS.map((variant) => (
        <div key={variant} className={styles.cards}>
          <Card variant={variant}>{variant} card</Card>
          <CardLink variant={variant} href="#cards">
            {variant} link
          </CardLink>
          <CardButton variant={variant}>{variant} button</CardButton>
          <CardButton variant={variant} isDisabled>
            {variant} disabled
          </CardButton>
        </div>
      ))}

      <h3 className={styles.groupTitle}>Badge: dot, text, status</h3>
      <div className={styles.row}>
        <Badge />
        <Badge aria-label="New activity" />
        <Badge>3</Badge>
        <Badge aria-label="12 unread">12</Badge>
        {STATUS_ROLES.map((status) => (
          <Badge key={status} status={status}>
            {status}
          </Badge>
        ))}
        {STATUS_ROLES.map((status) => (
          <Badge key={status} status={status} aria-label={`${status} dot`} />
        ))}
      </div>

      <h3 className={styles.groupTitle}>Divider: horizontal, inset, vertical</h3>
      <Card variant="outlined">
        Above
        <Divider />
        Between
        <Divider inset />
        Below
        <div className={styles.dividerRow}>
          Left
          <Divider orientation="vertical" />
          Middle
          <Divider orientation="vertical" inset />
          Right
        </div>
      </Card>
    </CatalogSection>
  );
}
