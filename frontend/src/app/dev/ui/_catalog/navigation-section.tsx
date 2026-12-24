'use client';

import { BriefcaseBusiness, FileText, Files, LayoutDashboard, Mail, Plus, Settings, ArrowLeft, Search } from 'lucide-react';

import { Fab } from '@/components/fab';
import { IconButton } from '@/components/icon-button';
import { NavigationBar } from '@/components/navigation-bar';
import { NavigationRail, type NavigationItem } from '@/components/navigation-rail';
import { TopAppBar } from '@/components/top-app-bar';

import { CatalogSection } from './catalog-section';
import styles from './catalog.module.css';

const item = (id: string, label: string, icon: NavigationItem['icon'], badge?: number): NavigationItem => ({
  id,
  label,
  icon,
  badge,
  href: `/dev/ui?page=${id}#navigation`,
});

const DOCUMENTS = item('documents', 'Tài liệu', <Files />);
const LETTERS = item('letters', 'Thư xin việc', <Mail />, 3);
const JOBS = item('jobs', 'Theo dõi ứng tuyển việc làm', <BriefcaseBusiness />);
const TEMPLATES = item('templates', '履歴書テンプレート', <FileText />);
const SETTINGS = item('settings', 'Cài đặt', <Settings />, 0);

export function NavigationSection() {
  return (
    <CatalogSection id="navigation" title="Navigation">
      <div className={styles.row} lang="vi">
        <NavigationRail
          aria-label="Không gian làm việc"
          activeId="letters"
          header={<LayoutDashboard aria-hidden="true" />}
          fab={<Fab icon={<Plus />} aria-label="Tạo CV mới" />}
          footer={
            <IconButton aria-label="Tìm kiếm">
              <Search />
            </IconButton>
          }
          items={[DOCUMENTS, LETTERS, JOBS, TEMPLATES, SETTINGS]}
        />
      </div>

      <div className={styles.phone} lang="vi">
        <NavigationBar aria-label="Ba mục" activeId="documents" items={[DOCUMENTS, LETTERS, JOBS]} />
        <NavigationBar aria-label="Năm mục" activeId="jobs" items={[DOCUMENTS, LETTERS, JOBS, TEMPLATES, SETTINGS]} />
      </div>

      <div className={styles.stack} lang="vi">
        <TopAppBar
          className={styles.wide}
          title="Thư xin việc"
          headingLevel={3}
          leading={
            <IconButton aria-label="Quay lại">
              <ArrowLeft />
            </IconButton>
          }
          trailing={
            <IconButton aria-label="Tìm trong thư">
              <Search />
            </IconButton>
          }
        />
        <TopAppBar className={styles.wide} title="Strings" size="large" headingLevel={3} />
        <TopAppBar
          className={styles.wide}
          title="Tất cả bản sơ yếu lý lịch của bạn"
          size="large"
          headingLevel={3}
          leading={
            <IconButton aria-label="Về trang chủ">
              <ArrowLeft />
            </IconButton>
          }
          trailing={
            <IconButton aria-label="Tìm CV">
              <Search />
            </IconButton>
          }
        />
      </div>
    </CatalogSection>
  );
}
