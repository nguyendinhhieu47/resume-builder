'use client';

import { useState } from 'react';
import {
  ArrowLeft,
  BriefcaseBusiness,
  Ellipsis,
  Eraser,
  CloudUpload,
  FileText,
  Files,
  House,
  Languages,
  LayoutDashboard,
  LayoutTemplate,
  Mail,
  MonitorSmartphone,
  Moon,
  Palette,
  PenLine,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Fab } from '@/components/fab';
import { IconButton } from '@/components/icon-button';
import { MenuButton } from '@/components/menu';
import { NavigationBar } from '@/components/navigation-bar';
import { NavigationRail, type NavigationItem } from '@/components/navigation-rail';
import { PageHeader, PageHeaderAccountContext } from '@/components/page-header';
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
const TRASH = item('trash', 'Thùng rác', <Trash2 />);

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

/** A menu with a header, a primary item, a submenu and toggles. */
function AccountMenuDemo() {
  const [language, setLanguage] = useState('vi');
  const [isOn, setOn] = useState<Record<string, boolean>>({ shared: true });

  return (
    <MenuButton
      trigger={<Button variant="outlined">Menu tài khoản</Button>}
      aria-label="Chế độ khách, CV đang lưu trên máy này"
      header={
        <div className={styles.row}>
          <Avatar name="Tuấn Anh" size={56} />
          <span>Chế độ khách</span>
        </div>
      }
      items={[
        { id: 'sign-in', label: 'Đăng nhập để đồng bộ', icon: <CloudUpload />, isPrimary: true },
        {
          kind: 'radio-group',
          id: 'language',
          label: 'Ngôn ngữ',
          icon: <Languages />,
          value: language,
          options: [
            { id: 'vi', label: 'Tiếng Việt' },
            { id: 'ja', label: '日本語' },
          ],
          onChange: setLanguage,
          isSubmenu: true,
        },
        {
          kind: 'toggle-group',
          id: 'device',
          label: 'Tùy chọn',
          options: [
            { id: 'dark', label: 'Giao diện tối', icon: <Moon />, isSelected: Boolean(isOn.dark) },
            {
              id: 'shared',
              label: 'Máy dùng chung',
              icon: <MonitorSmartphone />,
              description: 'Chỉ lưu tạm trong phiên trình duyệt này',
              isSelected: Boolean(isOn.shared),
            },
          ],
          onChange: (id, isSelected) => setOn((prev) => ({ ...prev, [id]: isSelected })),
        },
        { id: 'home', label: 'Về trang chủ', icon: <House />, href: '/' },
        { kind: 'divider', id: 'line' },
        { id: 'clear', label: 'Xóa phiên khách', icon: <Eraser />, isDanger: true },
      ]}
    />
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
          bottomItems={[TRASH]}
        />
        <AccountMenuDemo />
      </div>

      <div className={styles.stack} lang="vi">
        <PageHeader
          className={styles.wide}
          title="Ứng tuyển"
          count="7 cơ hội"
          actions={
            <>
              <Button variant="tonal" icon={<Upload />}>
                Nhập CSV
              </Button>
              <Button icon={<Plus />}>Thêm hồ sơ</Button>
            </>
          }
        />
      </div>

      {/* In a phone-wide window: icons stay beside the title, two text buttons wrap below it. */}
      <div className={styles.phone} lang="vi">
        <PageHeaderAccountContext value={<Avatar name="Tuấn Anh" size={48} />}>
          <PageHeader
            title="Ứng tuyển"
            actions={
              <>
                <IconButton aria-label="Tìm hồ sơ">
                  <Search />
                </IconButton>
                <IconButton aria-label="Thao tác khác">
                  <Ellipsis />
                </IconButton>
              </>
            }
          />
          <PageHeader
            title="Ứng tuyển"
            actions={
              <>
                <Button variant="tonal" icon={<Upload />}>
                  Nhập CSV
                </Button>
                <Button icon={<Plus />}>Thêm hồ sơ</Button>
              </>
            }
          />
          <PageHeader title="Tất cả bản sơ yếu lý lịch của bạn" count="128 tài liệu" />
        </PageHeaderAccountContext>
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
