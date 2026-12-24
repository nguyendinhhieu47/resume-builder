'use client';

import { useState } from 'react';
import {
  ArrowLeft,
  BriefcaseBusiness,
  Ellipsis,
  FileText,
  Files,
  LayoutDashboard,
  LayoutTemplate,
  Mail,
  Palette,
  PenLine,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

import { Fab } from '@/components/fab';
import { IconButton } from '@/components/icon-button';
import { NavigationBar } from '@/components/navigation-bar';
import { NavigationRail, type NavigationItem } from '@/components/navigation-rail';
import { Sheet } from '@/components/sheet';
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

const MODES = [
  { id: 'edit', label: 'Sửa', icon: <PenLine /> },
  { id: 'templates', label: 'Mẫu CV', icon: <LayoutTemplate /> },
  { id: 'design', label: 'Thiết kế', icon: <Palette /> },
  { id: 'ai', label: 'AI', icon: <Sparkles /> },
  { id: 'check', label: 'Kiểm tra', icon: <ShieldCheck /> },
] as const;

/** Button items: one that opens a sheet, and a bar that switches modes. */
function ButtonBars() {
  const [isMoreOpen, setMoreOpen] = useState(false);
  const [mode, setMode] = useState<string>('edit');
  const more: NavigationItem = {
    id: 'more',
    label: 'Thêm',
    icon: <Ellipsis />,
    hasPopup: 'dialog',
    isExpanded: isMoreOpen,
    onPress: () => setMoreOpen(true),
  };
  const modes = MODES.map(({ id, label, icon }): NavigationItem => ({ id, label, icon, onPress: () => setMode(id) }));

  return (
    <div className={styles.phone} lang="vi">
      <NavigationBar aria-label="Có nút Thêm" activeId="documents" items={[DOCUMENTS, LETTERS, more]} />
      <NavigationBar aria-label="Chế độ chỉnh sửa" activeId={mode} items={[modes[0], modes[1], modes[2], modes[3], modes[4]]} />
      <output>Chế độ: {mode}</output>
      <Sheet title="Thêm" isOpen={isMoreOpen} onOpenChange={setMoreOpen} closeLabel="Đóng">
        <p>Thùng rác, tích hợp và cài đặt.</p>
      </Sheet>
    </div>
  );
}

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

      <ButtonBars />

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
        <TopAppBar className={styles.wide} title="Strings" size="l" headingLevel={3} />
        <TopAppBar
          className={styles.wide}
          title="Tất cả bản sơ yếu lý lịch của bạn"
          size="l"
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
