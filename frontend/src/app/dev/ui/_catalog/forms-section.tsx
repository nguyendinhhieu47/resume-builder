'use client';

import { useRef, useState, type FormEvent } from 'react';
import { Briefcase, Eye, EyeOff, GraduationCap, Mail, Search, Sprout } from 'lucide-react';

import { Button } from '@/components/button';
import { Checkbox } from '@/components/checkbox';
import { CodeField } from '@/components/code-field';
import { IconButton } from '@/components/icon-button';
import { Radio, RadioGroup } from '@/components/radio-group';
import { Select, type SelectItem } from '@/components/select';
import { Slider } from '@/components/slider';
import { Switch } from '@/components/switch';
import { TextField } from '@/components/text-field';

import { CatalogSection } from './catalog-section';
import styles from './catalog.module.css';

type Level = 'intern' | 'junior' | 'middle' | 'senior' | 'lead';

const LEVELS: Array<SelectItem<Level>> = [
  { id: 'intern', label: 'Thực tập sinh', icon: <GraduationCap />, description: 'Chưa có kinh nghiệm' },
  { id: 'junior', label: 'Nhân viên', icon: <Sprout /> },
  { id: 'middle', label: 'Chuyên viên', icon: <Briefcase /> },
  { id: 'lead', label: 'Quản lý (chưa mở)', isDisabled: true },
  { id: 'senior', label: 'Trưởng nhóm', description: 'Từ năm năm kinh nghiệm và đã từng dẫn dắt người khác' },
];

const LONG_ERROR =
  'Địa chỉ email này chưa đúng định dạng, bạn vui lòng kiểm tra lại phần tên miền rồi nhập lại nhé.';
const LONG_LABEL = 'Mô tả ngắn gọn mục tiêu nghề nghiệp trong năm năm tới của bạn';

export function FormsSection() {
  const [level, setLevel] = useState<Level | null>(null);
  const [filled, setFilled] = useState<Level | null>('middle');
  const [showPassword, setShowPassword] = useState(false);
  const [on, setOn] = useState(true);
  const [years, setYears] = useState(3);
  const [submitted, setSubmitted] = useState('');
  const [code, setCode] = useState('');
  const [completed, setCompleted] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(new URLSearchParams(new FormData(event.currentTarget) as never).toString());
  };

  return (
    <>
      {(['filled', 'outlined'] as const).map((variant) => (
        <CatalogSection key={variant} id={`fields-${variant}`} title={`Text fields and select, ${variant}`}>
          <div className={styles.phone} lang="vi">
            <TextField variant={variant} label="Họ và tên" supportingText="Như trên căn cước công dân" />
            <TextField variant={variant} label="Email" type="email" defaultValue="an.nguyen@example.com" leadingIcon={<Mail />} />
            <TextField variant={variant} label="Trang cá nhân" type="url" placeholder="https://" leadingIcon={<Search />} />
            <TextField
              variant={variant}
              label="Mật khẩu"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              trailing={
                <IconButton
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  size="s"
                  onPress={() => setShowPassword((shown) => !shown)}
                >
                  {showPassword ? <EyeOff /> : <Eye />}
                </IconButton>
              }
            />
            <TextField variant={variant} label={LONG_LABEL} />
            <TextField variant={variant} label={`${LONG_LABEL} (đã nhập)`} defaultValue="Trở thành kiến trúc sư phần mềm" />
            <TextField variant={variant} label="これから五年間のキャリア目標を簡潔に説明してください（日本語）" />
            <TextField variant={variant} label={LONG_LABEL} multiline />
            <TextField variant={variant} label="Tìm kiếm" type="search" placeholder="Tìm CV" hideLabel leadingIcon={<Search />} />
            <TextField variant={variant} label="Giới thiệu bản thân" multiline supportingText="Tự giãn theo nội dung" />
            <TextField variant={variant} label="Ngôn ngữ (có gợi ý)" suggestions={['Tiếng Việt', 'Tiếng Anh', 'Tiếng Nhật']} />
            <TextField variant={variant} label="Đã tắt" isDisabled />
            <TextField variant={variant} label="Đã tắt, có nội dung" isDisabled defaultValue="Không sửa được" />
            <TextField variant={variant} label="Email công việc" defaultValue="an@@example" errorMessage={LONG_ERROR} supportingText="Bị thay bằng lỗi" />
            <TextField variant={variant} label="Sai, không có lời nhắn" isInvalid supportingText="Chữ gợi ý vẫn còn" />

            <Select variant={variant} label="Cấp bậc" placeholder="Chọn cấp bậc" items={LEVELS} selectedKey={level} onSelectionChange={setLevel} supportingText="Cấp bậc đang ứng tuyển" />
            <Select variant={variant} label={LONG_LABEL} placeholder="Chọn cấp bậc" items={LEVELS} selectedKey={level} onSelectionChange={setLevel} />
            <Select variant={variant} label="Cấp bậc hiện tại" placeholder="Chọn cấp bậc" items={LEVELS} selectedKey={filled} onSelectionChange={setFilled} />
            <Select variant={variant} label="Cấp bậc (ẩn nhãn)" hideLabel placeholder="Lọc theo cấp bậc" items={LEVELS} selectedKey={level} onSelectionChange={setLevel} />
            <Select variant={variant} label="Cấp bậc đã tắt" placeholder="Chọn cấp bậc" items={LEVELS} selectedKey="junior" onSelectionChange={() => {}} isDisabled />
            <Select variant={variant} label="Cấp bậc bắt buộc" placeholder="Chọn cấp bậc" items={LEVELS} selectedKey={null} onSelectionChange={() => {}} errorMessage="Bạn cần chọn một cấp bậc." />
          </div>
        </CatalogSection>
      ))}

      <CatalogSection id="code-field" title="Code field">
        <div className={styles.phone} lang="vi">
          <CodeField
            label="Mã 6 số"
            value={code}
            onChange={setCode}
            onComplete={(entered) => setCompleted((all) => [...all, entered])}
            description="Dán 123 456 hoặc gõ số toàn chiều rộng đều được"
          />
          <output>Đã nhập đủ: {completed.join(', ') || 'chưa lần nào'}</output>
          <CodeField label="Mã 6 số, bị sai" value="123456" onChange={() => {}} errorMessage={LONG_ERROR} />
          <CodeField label="Mã 6 số, đã tắt" value="123" onChange={() => {}} isDisabled />
        </div>
        <div className={styles.narrow} lang="vi">
          <CodeField label="Trong khung 280px" value={code} onChange={setCode} />
        </div>
      </CatalogSection>

      <CatalogSection id="refs" title="Refs">
        <div className={styles.phone} lang="vi">
          <TextField label="Ô nhận con trỏ từ nút" inputRef={inputRef} />
          <Button variant="outlined" onPress={() => inputRef.current?.focus()}>
            Đưa con trỏ vào ô
          </Button>
        </div>
      </CatalogSection>

      <CatalogSection id="toggles" title="Checkbox, radio, switch">
        <div className={styles.phone} lang="vi">
          <div className={styles.stack}>
            <Checkbox>Chưa chọn</Checkbox>
            <Checkbox defaultSelected>Đã chọn</Checkbox>
            <Checkbox isIndeterminate>Chọn một phần</Checkbox>
            <Checkbox isInvalid>Tôi đồng ý với điều khoản sử dụng và chính sách bảo mật dữ liệu cá nhân</Checkbox>
            <Checkbox isInvalid defaultSelected>
              Sai, đã chọn
            </Checkbox>
            <Checkbox isDisabled>Đã tắt</Checkbox>
            <Checkbox isDisabled defaultSelected>
              Đã tắt, đã chọn
            </Checkbox>
          </div>
          <RadioGroup label="Ngôn ngữ CV" defaultValue="vi">
            <Radio value="vi">Tiếng Việt</Radio>
            <Radio value="en">Tiếng Anh</Radio>
            <Radio value="ja" isDisabled>
              Tiếng Nhật (đã tắt)
            </Radio>
          </RadioGroup>
          <Checkbox errorMessage="Bạn cần đồng ý với điều khoản thì mới tiếp tục được.">Đồng ý điều khoản</Checkbox>
          <RadioGroup label="Mẫu CV" errorMessage="Bạn cần chọn một mẫu CV.">
            <Radio value="one">Một cột</Radio>
            <Radio value="two">Hai cột</Radio>
          </RadioGroup>
          <RadioGroup label="Khổ giấy" orientation="horizontal" isInvalid>
            <Radio value="a4">A4</Radio>
            <Radio value="letter">Letter</Radio>
          </RadioGroup>
          <RadioGroup label="Nhóm đã tắt" orientation="horizontal" isDisabled defaultValue="a">
            <Radio value="a">Có</Radio>
            <Radio value="b">Không</Radio>
          </RadioGroup>
          <div className={styles.stack}>
            <Switch isSelected={on} onChange={setOn}>
              Công khai hồ sơ
            </Switch>
            <Switch>Đang tắt</Switch>
            <Switch isDisabled>Đã vô hiệu</Switch>
            <Switch isDisabled defaultSelected>
              Đã vô hiệu, đang bật
            </Switch>
          </div>
        </div>
      </CatalogSection>

      <CatalogSection id="sliders" title="Slider">
        <div className={styles.phone} lang="vi">
          <Slider label="Cỡ chữ" defaultValue={40} />
          <Slider label="Số năm kinh nghiệm" ticks minValue={0} maxValue={10} value={years} onChange={setYears} />
          <Slider label="Độ giãn dòng" defaultValue={0.5} maxValue={1} step={0.05} formatOptions={{ style: 'percent' }} />
          <Slider label="Không hiện giá trị" showValue={false} defaultValue={0} />
          <Slider label="Đã tắt" isDisabled ticks maxValue={5} defaultValue={3} />
        </div>
      </CatalogSection>

      <CatalogSection id="form" title="Plain form">
        <form className={styles.phone} onSubmit={submit} lang="vi">
          <TextField label="Tên (bắt buộc)" name="fullName" isRequired autoComplete="name" />
          <TextField label="Ghi chú" name="note" multiline rows={2} />
          <TextField label="Mã giới thiệu" name="code" defaultValue="ABC" errorMessage="Máy chủ báo mã này đã hết hạn." />
          <Select label="Cấp bậc" name="level" isRequired placeholder="Chọn cấp bậc" items={LEVELS} selectedKey={level} onSelectionChange={setLevel} />
          <Checkbox name="terms" value="accepted" isRequired>
            Đồng ý
          </Checkbox>
          <RadioGroup label="Ngôn ngữ" name="language" isRequired defaultValue="vi" orientation="horizontal">
            <Radio value="vi">Việt</Radio>
            <Radio value="en">Anh</Radio>
          </RadioGroup>
          <Switch name="public">Công khai</Switch>
          <Slider label="Điểm mong muốn" name="score" defaultValue={80} />
          <Button type="submit">Gửi</Button>
          <output>{submitted}</output>
        </form>
      </CatalogSection>
    </>
  );
}
