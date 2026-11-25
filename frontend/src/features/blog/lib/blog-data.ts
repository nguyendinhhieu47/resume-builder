export interface Article {
  id: string;
  category: 'sys-design' | 'ats-core' | 'bare-metal';
  categoryLabel: string;
  iconName: string;
  index: string;
  date: string;
  size: string;
  tech: string;
  readTime: string;
  badgeLabel: string;
  title: string;
  excerpt: string;
  content: string;
  meta: string;
}

export interface RFCItem {
  id: string;
  title: string;
  desc: string;
  domain: string;
  format: string;
  size: string;
  url: string;
}

export const ARTICLES_EN: Article[] = [
  {
    id: '1',
    category: 'sys-design',
    categoryLabel: 'Distributed Systems',
    iconName: 'server',
    index: '01',
    date: '2026-10-14',
    size: '14.8 KB',
    tech: 'C++ / SEASTAR',
    readTime: '12 MIN',
    badgeLabel: 'DEEP DIVE',
    title: 'Why We Replaced Kafka with Redpanda on an 8GB Bare-Metal Server',
    excerpt: 'Analyzing Linux PageCache kernel locks vs Seastar\'s shared-nothing thread-per-core architecture. Eliminating latency spikes under 100k msg/s while reducing RAM usage from 1.5GB to 62MB.',
    meta: '2026-10-14 · 14,820 BYTES · C++ / SEASTAR · AUTHOR: KASSA',
    content: `
      <p class="lead">Running Apache Kafka on a dedicated 8GB RAM host alongside production databases is an invitation to Out-Of-Memory kernel panics. Here is how switching to Redpanda eliminated PageCache lockups and reclaimed 95% of memory headroom.</p>

      <h3>1. The Linux PageCache Trap</h3>
      <p>Traditional Apache Kafka relies heavily on the Linux PageCache. Data is written to OS memory via standard <code>write()</code> syscalls and transferred to network sockets using <code>sendfile()</code>. On high-memory enterprise clusters, this architecture is blazing fast. However, under constrained physical RAM (8GB total):</p>
      <ul>
        <li>When disk write throughput reaches saturation, the Linux kernel triggers <code>dirty_throttle</code>.</li>
        <li>Every incoming produce thread is forcefully blocked until dirty pages are flushed to NVMe.</li>
        <li>This causes catastrophic <strong>p99 latency spikes up to 88ms</strong>, even when CPU load remains below 30%.</li>
      </ul>

      <div class="schematic-callout">
        <div class="schematic-callout__label">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10"></circle></svg>
          KERNEL I/O BOTTLENECK IDENTIFIED
        </div>
        The Linux PageCache dirty page writeback mechanism creates uncontrolled lock contention across user threads when swap space is activated on low-RAM hosts.
      </div>

      <h3>2. Redpanda: Thread-per-Core & O_DIRECT</h3>
      <p>Redpanda fundamentally changes this paradigm by opening log segment files with the <code>O_DIRECT</code> flag. All kernel PageCache caching is bypassed. Memory buffers are maintained strictly within user-space memory pools:</p>

      <div class="schematic-code">
        <div class="schematic-code__bar">
          <span>redpanda_iouring_writer.cpp</span>
          <span>C++20 / Seastar</span>
        </div>
        <pre><code>// Direct I/O ring submission without kernel page buffer
io_uring_sqe* sqe = io_uring_get_sqe(&ring);
io_uring_prep_write_fixed(
    sqe,
    fd_direct,
    aligned_buffer.data(),
    RECORD_BATCH_SIZE,
    offset,
    buf_index
);
sqe->flags |= IOSQE_ASYNC;
io_uring_submit(&ring);</code></pre>
      </div>

      <h3>3. Measured Bare-Metal Benchmarks</h3>
      <p>Across a 72-hour stress test at 50,000 messages per second on our Intel i5 headless node, Redpanda consumed a steady <strong>62MB RSS</strong> compared to Kafka's 1,480MB JVM heap, while p99 latency stabilized at <strong>1.4ms</strong>.</p>
    `
  },
  {
    id: '2',
    category: 'ats-core',
    categoryLabel: 'ATS Parsing',
    iconName: 'file-search',
    index: '02',
    date: '2026-10-08',
    size: '11.2 KB',
    tech: 'RUST / TYPST',
    readTime: '9 MIN',
    badgeLabel: 'CASE STUDY',
    title: 'Reverse Engineering Corporate ATS: Reverse PDF (x,y) Coordinate Extraction',
    excerpt: 'Why two-column resumes get shredded by enterprise ATS parsers, and how our single-pass Rust-powered Typst pipeline guarantees 100% parseability without LLM hallucination.',
    meta: '2026-10-08 · 11,240 BYTES · RUST / TYPST · AUTHOR: KASSA',
    content: `
      <p class="lead">Most corporate Applicant Tracking Systems (Workday, Greenhouse, Taleo) do not use advanced LLMs to read resumes. They use brute-force coordinate sorting that breaks two-column formats. Here is the math behind parseability.</p>

      <h3>1. The Coordinate Sorting Disaster</h3>
      <p>When an ATS parser extracts text streams from a PDF, it inspects character coordinates <code>(x, y)</code>. If a candidate uses a modern two-column design, naive parsers merge left and right lines horizontally if they share similar vertical heights. A sentence like "Built high-throughput payment gateways" on the left column gets mixed with "Hobbies: Marathon Running" on the right column.</p>

      <div class="schematic-callout">
        <div class="schematic-callout__label">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10"></circle></svg>
          ATS PARSEABILITY METRIC: 40% TOTAL WEIGHT
        </div>
        Standardizing to a strict 1-column layout with explicit section headers and standardized /ToUnicode CMap ensures 100.0% machine legibility across legacy enterprise parsers.
      </div>

      <h3>2. The Typst 1-Column Single-Pass Compiler</h3>
      <p>Instead of running heavyweight Headless Chromium via Puppeteer (which consumes 400MB RAM and takes 1,200ms per PDF), our workbench compiles raw Typst source code into standardized ATS PDFs in <strong>under 85ms</strong> consuming only 30MB of RAM.</p>

      <div class="schematic-code">
        <div class="schematic-code__bar">
          <span>harvard_ats_template.typ</span>
          <span>Typst 0.11</span>
        </div>
        <pre><code>#set page(paper: "a4", margin: (x: 1.5cm, y: 1.8cm))
#set text(font: "Linux Libertine", size: 10.5pt, fill: rgb("#121214"))
#show heading.where(level: 1): it => block[
  #text(size: 11pt, weight: "bold", tracking: 0.1em)[#upper(it.body)]
  #v(-4pt)
  #line(length: 100%, stroke: 0.5pt + rgb("#121214"))
]</code></pre>
      </div>
    `
  },
  {
    id: '3',
    category: 'ats-core',
    categoryLabel: 'Semantic Search',
    iconName: 'sparkles',
    index: '03',
    date: '2026-09-29',
    size: '16.4 KB',
    tech: 'ONNX / PGVECTOR',
    readTime: '10 MIN',
    badgeLabel: 'ALGORITHM',
    title: 'Bullet-to-Requirement: Fine-Grained Semantic Matching with ONNX INT8',
    excerpt: 'Combining normalized BM25 keyword frequency with 384-dimensional dense vectors running at 12ms per sentence on CPU. Highlighting Semantic Gaps in industrial signal orange.',
    meta: '2026-09-29 · 16,400 BYTES · ONNX / PGVECTOR · AUTHOR: KASSA',
    content: `
      <p class="lead">How we calculate semantic match scores and detect missing skills between Job Descriptions and CV bullet points without paying $0.03 per API call to external cloud LLMs.</p>

      <h3>1. The Granular Alignment Problem</h3>
      <p>Calculating the cosine similarity of an entire CV against an entire Job Description produces an inaccurate macro score that hides missing core qualifications. Our pipeline separates both documents into discrete sentence vectors:</p>
      <ul>
        <li><strong>Job Description:</strong> Decomposed into <em>M</em> specific requirement clauses (typically 8–12 sentences).</li>
        <li><strong>Candidate CV:</strong> Decomposed into <em>N</em> bullet points (typically 12–20 bullets).</li>
      </ul>

      <h3>2. Matrix Multiplication via ONNX Runtime INT8</h3>
      <p>Using quantized <code>bge-small-en-v1.5</code> weights, 384-dimensional dense vectors are generated in 12ms per sentence on raw CPU cores. A fast matrix dot product yields an <em>M × N</em> similarity matrix:</p>

      <div class="schematic-code">
        <div class="schematic-code__bar">
          <span>matrix_matcher.py</span>
          <span>ONNX Runtime CPU</span>
        </div>
        <pre><code># Dot product of normalized requirement and bullet vectors
sim_matrix = np.matmul(req_embeddings, cv_embeddings.T)

# Find strongest bullet match for each requirement
max_scores = np.max(sim_matrix, axis=1)
semantic_gaps = [
    requirements[i] for i, s in enumerate(max_scores) if s < 0.50
]</code></pre>
      </div>

      <div class="schematic-callout">
        <div class="schematic-callout__label">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10"></circle></svg>
          2% SIGNAL ORANGE TRIGGER
        </div>
        Whenever a requirement falls below the 0.50 similarity threshold, the workbench fires the industrial signal accent (#FF4F00) alert to prompt candidate review.
      </div>
    `
  },
  {
    id: '4',
    category: 'bare-metal',
    categoryLabel: 'Bare-Metal Infra',
    iconName: 'hard-drive',
    index: '04',
    date: '2026-09-18',
    size: '9.8 KB',
    tech: 'LINUX / DOCKER',
    readTime: '8 MIN',
    badgeLabel: 'INFRASTRUCTURE',
    title: 'Zero-OOM Architecture: Hosting 5 Production Services on 8GB DDR4 RAM',
    excerpt: 'Tuning Ubuntu 24.04 LTS headless, purging snapd, configuring 8GB swap buffers, and enforcing cgroup v2 memory boundaries to achieve 99.99% bare-metal uptime.',
    meta: '2026-09-18 · 9,800 BYTES · LINUX / DOCKER · AUTHOR: KASSA',
    content: `
      <p class="lead">Running a complete open-source developer platform with PostgreSQL, pgvector, Redpanda, Meilisearch, and Next.js on an 8GB machine requires uncompromising kernel discipline.</p>

      <h3>1. Linux Kernel Tuning & Cgroup Limits</h3>
      <p>By default, Linux permits memory overcommit which can trigger the dreaded OOM Killer without warning. We restrict each container with strict cgroup v2 hard limits:</p>
      <ul>
        <li><code>vm.swappiness = 10</code> to keep memory active on NVMe swap without thrashing.</li>
        <li><code>vm.dirty_background_ratio = 5</code> to flush pages continuously.</li>
        <li>Hard caps on container memory so no rogue container can bring down the host.</li>
      </ul>
    `
  },
  {
    id: '5',
    category: 'bare-metal',
    categoryLabel: 'Performance Benchmark',
    iconName: 'gauge',
    index: '05',
    date: '2026-09-05',
    size: '8.1 KB',
    tech: 'RUST / COMPILERS',
    readTime: '6 MIN',
    badgeLabel: 'BENCHMARK',
    title: 'Killing Puppeteer: 85ms PDF Generation with Typst Rust Binary',
    excerpt: 'Why spawning headless Chromium instances for CV rendering was a catastrophic waste of RAM, and how a 35MB standalone Typst binary slashed compile latency by 93%.',
    meta: '2026-09-05 · 8,100 BYTES · RUST / COMPILERS · AUTHOR: KASSA',
    content: `
      <p class="lead">Headless Chrome consumes 300MB–500MB per render tab and takes 1–2 seconds to boot. In contrast, Typst compiles complex layout documents directly to native PDF vectors in under 85 milliseconds.</p>

      <h3>1. Memory Comparison Under High Concurrency</h3>
      <p>Under 20 concurrent PDF export requests, Chromium instances exhaust 6GB of system RAM, while Typst worker pools consume fewer than 250MB total.</p>
    `
  },
  {
    id: '6',
    category: 'sys-design',
    categoryLabel: 'Real-Time Systems',
    iconName: 'activity',
    index: '06',
    date: '2026-08-28',
    size: '18.9 KB',
    tech: 'CONCURRENCY',
    readTime: '14 MIN',
    badgeLabel: 'DEEP DIVE',
    title: 'Lock-Free Concurrency in Practice: Zero-Allocation Telemetry Streaming',
    excerpt: 'Implementing cacheline-padded ring buffers in Go and C++ to feed the SSE live telemetry heartbeat without triggering garbage collection pauses or thread contention.',
    meta: '2026-08-28 · 18,900 BYTES · CONCURRENCY · AUTHOR: KASSA',
    content: `
      <p class="lead">Lock contention between telemetry collectors and real-time SSE broadcasting threads can easily introduce jitter. Here is our design of a lock-free single-producer multi-consumer ring buffer.</p>

      <h3>1. False Sharing Elimination</h3>
      <p>Aligning pointers to 64-byte CPU cache line boundaries guarantees that independent cores do not invalidate each other's L1/L2 caches when updating metrics.</p>
    `
  }
];

export const ARTICLES_VI: Article[] = [
  {
    id: '1',
    category: 'sys-design',
    categoryLabel: 'Hệ Thống Phân Tán',
    iconName: 'server',
    index: '01',
    date: '2026-10-14',
    size: '14.8 KB',
    tech: 'C++ / SEASTAR',
    readTime: '12 PHÚT',
    badgeLabel: 'PHÂN TÍCH SÂU',
    title: 'Tại sao chúng tôi thay thế Kafka bằng Redpanda trên máy chủ Bare-Metal 8GB RAM',
    excerpt: 'Phân tích hiện tượng khóa Linux PageCache so với kiến trúc thread-per-core shared-nothing của Seastar. Triệt tiêu gai trễ dưới tải 100k msg/s và giảm tiêu thụ RAM từ 1.5GB xuống còn 62MB.',
    meta: '2026-10-14 · 14,820 BYTES · C++ / SEASTAR · TÁC GIẢ: KASSA',
    content: `
      <p class="lead">Vận hành Apache Kafka trên máy chủ vật lý chỉ có 8GB RAM cùng lúc với các database production là lời mời gọi thẳng đến thảm họa Out-Of-Memory kernel panics. Dưới đây là cách việc chuyển sang Redpanda đã loại bỏ hoàn toàn hiện tượng nghẽn PageCache và giải phóng 95% bộ nhớ.</p>

      <h3>1. Cái bẫy PageCache của Linux Kernel</h3>
      <p>Apache Kafka truyền thống phụ thuộc rất lớn vào Linux PageCache. Dữ liệu được ghi vào bộ nhớ hệ điều hành qua syscall <code>write()</code> tiêu chuẩn và truyền thẳng tới socket mạng thông qua <code>sendfile()</code>. Trên các cụm máy chủ doanh nghiệp dung lượng RAM dồi dào, kiến trúc này chạy cực nhanh. Tuy nhiên, dưới điều kiện RAM vật lý eo hẹp (8GB tổng cộng):</p>
      <ul>
        <li>Khi thông lượng ghi đĩa đạt ngưỡng bão hòa, Linux kernel kích hoạt cơ chế <code>dirty_throttle</code>.</li>
        <li>Mọi luồng produce gửi tin đến đều bị chặn cứng cho đến khi các trang bẩn (dirty pages) được flush xuống ổ NVMe.</li>
        <li>Điều này tạo ra những <strong>gai độ trễ p99 lên tới 88ms</strong>, ngay cả khi CPU load vẫn dưới mức 30%.</li>
      </ul>

      <div class="schematic-callout">
        <div class="schematic-callout__label">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10"></circle></svg>
          NÚT THẮT CỔ CHAI I/O KERNEL ĐÃ ĐƯỢC XÁC ĐỊNH
        </div>
        Cơ chế ghi lùi (writeback) trang bẩn của Linux PageCache gây ra xung đột khóa mất kiểm soát giữa các luồng người dùng khi swap space bị kích hoạt trên máy chủ ít RAM.
      </div>

      <h3>2. Redpanda: Kiến Trúc Thread-per-Core & O_DIRECT</h3>
      <p>Redpanda thay đổi hoàn toàn mô hình này bằng cách mở các file phân đoạn log với cờ <code>O_DIRECT</code>. Toàn bộ tầng đệm PageCache của kernel bị bỏ qua. Các vùng đệm bộ nhớ được quản lý hoàn toàn bên trong memory pool tầng user-space:</p>

      <div class="schematic-code">
        <div class="schematic-code__bar">
          <span>redpanda_iouring_writer.cpp</span>
          <span>C++20 / Seastar</span>
        </div>
        <pre><code>// Direct I/O ring submission không qua kernel page buffer
io_uring_sqe* sqe = io_uring_get_sqe(&ring);
io_uring_prep_write_fixed(
    sqe,
    fd_direct,
    aligned_buffer.data(),
    RECORD_BATCH_SIZE,
    offset,
    buf_index
);
sqe->flags |= IOSQE_ASYNC;
io_uring_submit(&ring);</code></pre>
      </div>

      <h3>3. Đo Đạc Benchmark Thực Tế trên Bare-Metal</h3>
      <p>Qua bài kiểm tra chịu tải liên tục 72 giờ ở mức 50.000 tin nhắn/giây trên cụm Intel i5 headless, Redpanda chỉ tiêu thụ ổn định <strong>62MB RSS</strong> so với 1.480MB JVM heap của Kafka, trong khi độ trễ p99 ổn định ngoạn mục ở mức <strong>1.4ms</strong>.</p>
    `
  },
  {
    id: '2',
    category: 'ats-core',
    categoryLabel: 'Bóc Tách ATS',
    iconName: 'file-search',
    index: '02',
    date: '2026-10-08',
    size: '11.2 KB',
    tech: 'RUST / TYPST',
    readTime: '9 PHÚT',
    badgeLabel: 'NGHIÊN CỨU',
    title: 'Dịch ngược hệ thống ATS doanh nghiệp: Bóc tách tọa độ (x,y) dòng văn bản PDF',
    excerpt: 'Tại sao CV 2 cột thường bị các bộ phân tích ATS doanh nghiệp xé nhỏ dữ liệu, và cách pipeline Typst bằng Rust bảo đảm trích xuất chuẩn xác 100% không ảo giác.',
    meta: '2026-10-08 · 11,240 BYTES · RUST / TYPST · TÁC GIẢ: KASSA',
    content: `
      <p class="lead">Hầu hết các Hệ thống Quản lý Tuyển dụng doanh nghiệp (Workday, Greenhouse, Taleo) không dùng LLM hiện đại để đọc CV. Chúng dùng thuật toán sắp xếp tọa độ thô sơ dẫn đến việc làm gãy định dạng 2 cột. Dưới đây là cơ chế toán học đằng sau.</p>

      <h3>1. Thảm Họa Sắp Xếp Tọa Độ (Coordinate Sorting)</h3>
      <p>Khi bộ phân tích ATS bóc tách các luồng ký tự từ file PDF, nó dựa vào tọa độ ký tự <code>(x, y)</code>. Nếu ứng viên sử dụng mẫu 2 cột hiện đại, các bộ bóc tách thô sơ sẽ gộp dòng văn bản bên trái và bên phải theo chiều ngang nếu chúng có cùng độ cao trục Y. Câu văn như "Xây dựng cổng thanh toán thông lượng cao" bên cột trái sẽ bị nối nhầm với "Sở thích: Chạy Marathon" ở cột phải.</p>

      <div class="schematic-callout">
        <div class="schematic-callout__label">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10"></circle></svg>
          TRỌNG SỐ ĐỘ KHẢ PHÂN TÍCH ATS: 40% TỔNG ĐIỂM
        </div>
        Chuẩn hóa tài liệu sang bố cục 1 cột nghiêm ngặt với tiêu đề phân vùng rõ ràng và bảng mã /ToUnicode CMap chuẩn bảo đảm máy móc đọc hiểu chuẩn xác 100.0% trên mọi parser cũ.
      </div>

      <h3>2. Trình Biên Dịch Typst 1 Cột Single-Pass</h3>
      <p>Thay vì chạy Headless Chromium nặng nề qua Puppeteer (chiếm 400MB RAM và mất 1.200ms mỗi file PDF), bộ công cụ của chúng tôi biên dịch mã nguồn Typst thành file PDF chuẩn ATS trong <strong>chưa đầy 85ms</strong> với mức tiêu thụ vỏn vẹn 30MB RAM.</p>

      <div class="schematic-code">
        <div class="schematic-code__bar">
          <span>harvard_ats_template.typ</span>
          <span>Typst 0.11</span>
        </div>
        <pre><code>#set page(paper: "a4", margin: (x: 1.5cm, y: 1.8cm))
#set text(font: "Linux Libertine", size: 10.5pt, fill: rgb("#121214"))
#show heading.where(level: 1): it => block[
  #text(size: 11pt, weight: "bold", tracking: 0.1em)[#upper(it.body)]
  #v(-4pt)
  #line(length: 100%, stroke: 0.5pt + rgb("#121214"))
]</code></pre>
      </div>
    `
  },
  {
    id: '3',
    category: 'ats-core',
    categoryLabel: 'Tìm Kiếm Ngữ Nghĩa',
    iconName: 'sparkles',
    index: '03',
    date: '2026-09-29',
    size: '16.4 KB',
    tech: 'ONNX / PGVECTOR',
    readTime: '10 PHÚT',
    badgeLabel: 'THUẬT TOÁN',
    title: 'So khớp gạch đầu dòng với JD: Khớp ngữ nghĩa chi tiết với ONNX INT8',
    excerpt: 'Kết hợp tần suất từ khóa BM25 chuẩn hóa với vector 384 chiều chạy ở tốc độ 12ms/câu trên CPU. Cảnh báo khoảng trống kỹ năng bằng màu cam tín hiệu công nghiệp.',
    meta: '2026-09-29 · 16,400 BYTES · ONNX / PGVECTOR · TÁC GIẢ: KASSA',
    content: `
      <p class="lead">Cách chúng tôi tính điểm tương đồng ngữ nghĩa và phát hiện kỹ năng còn thiếu giữa Mô tả Công việc và các gạch đầu dòng trong CV mà không tốn $0.03 cho mỗi lượt gọi API LLM đám mây bên ngoài.</p>

      <h3>1. Bài Toán Căn Chỉnh Ngữ Nghĩa Hạt Mịn</h3>
      <p>Tính độ tương đồng Cosine của toàn bộ CV so với toàn bộ Mô tả Công việc thường chỉ tạo ra điểm số vĩ mô thiếu chính xác, che giấu đi những tiêu chuẩn cốt lõi bị thiếu. Pipeline của chúng tôi phân rã cả hai tài liệu thành các vector câu đơn lẻ:</p>
      <ul>
        <li><strong>Bản mô tả công việc (JD):</strong> Được phân rã thành <em>M</em> điều khoản yêu cầu cụ thể (thường từ 8–12 câu).</li>
        <li><strong>CV Ứng viên:</strong> Được phân rã thành <em>N</em> gạch đầu dòng thành tích (thường từ 12–20 bullets).</li>
      </ul>

      <h3>2. Phép Nhân Ma Trận qua ONNX Runtime INT8</h3>
      <p>Sử dụng trọng số lượng tử hóa <code>bge-small-en-v1.5</code>, các vector đậm đặc 384 chiều được sinh ra trong 12ms/câu trên CPU. Phép tích vô hướng ma trận nhanh tạo ra ma trận tương đồng kích thước <em>M × N</em>:</p>

      <div class="schematic-code">
        <div class="schematic-code__bar">
          <span>matrix_matcher.py</span>
          <span>ONNX Runtime CPU</span>
        </div>
        <pre><code># Tích vô hướng vector yêu cầu và gạch đầu dòng chuẩn hóa
sim_matrix = np.matmul(req_embeddings, cv_embeddings.T)

# Tìm câu có độ tương đồng cao nhất cho từng yêu cầu
max_scores = np.max(sim_matrix, axis=1)
semantic_gaps = [
    requirements[i] for i, s in enumerate(max_scores) if s < 0.50
]</code></pre>
      </div>

      <div class="schematic-callout">
        <div class="schematic-callout__label">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10"></circle></svg>
          KÍCH HOẠT MÀU CAM TÍN HIỆU 2%
        </div>
        Bất cứ khi nào một yêu cầu rơi xuống dưới ngưỡng tương đồng 0.50, hệ thống sẽ kích hoạt cảnh báo màu cam tín hiệu công nghiệp (#FF4F00) để nhắc ứng viên bổ sung.
      </div>
    `
  },
  {
    id: '4',
    category: 'bare-metal',
    categoryLabel: 'Hạ Tầng Bare-Metal',
    iconName: 'hard-drive',
    index: '04',
    date: '2026-09-18',
    size: '9.8 KB',
    tech: 'LINUX / DOCKER',
    readTime: '8 PHÚT',
    badgeLabel: 'HẠ TẦNG',
    title: 'Kiến trúc Không-OOM: Vận hành 5 dịch vụ Production trên 8GB RAM DDR4',
    excerpt: 'Tối ưu hóa Ubuntu 24.04 LTS headless, gỡ bỏ snapd, cấu hình 8GB swap buffer và thực thi giới hạn cgroup v2 để đạt 99.99% uptime bare-metal.',
    meta: '2026-09-18 · 9,800 BYTES · LINUX / DOCKER · TÁC GIẢ: KASSA',
    content: `
      <p class="lead">Vận hành một nền tảng developer mã nguồn mở hoàn chỉnh với PostgreSQL, pgvector, Redpanda, Meilisearch và Next.js trên một cỗ máy 8GB đòi hỏi kỷ luật nghiêm ngặt ở tầng kernel.</p>

      <h3>1. Tinh Chỉnh Linux Kernel & Giới Hạn Cgroup</h3>
      <p>Theo mặc định, Linux cho phép memory overcommit có thể kích hoạt OOM Killer bất ngờ tắt dịch vụ. Chúng tôi giới hạn từng container với hạn ngạch cgroup v2 cứng nhắc:</p>
      <ul>
        <li><code>vm.swappiness = 10</code> để giữ bộ nhớ hoạt động trên NVMe swap mà không gây thrashing.</li>
        <li><code>vm.dirty_background_ratio = 5</code> để flush các trang bẩn liên tục.</li>
        <li>Đặt hard cap bộ nhớ container để không một tiến trình nào có thể kéo sập máy chủ chủ.</li>
      </ul>
    `
  },
  {
    id: '5',
    category: 'bare-metal',
    categoryLabel: 'Đo Lường Hiệu Năng',
    iconName: 'gauge',
    index: '05',
    date: '2026-09-05',
    size: '8.1 KB',
    tech: 'RUST / COMPILERS',
    readTime: '6 PHÚT',
    badgeLabel: 'ĐO LƯỜNG',
    title: 'Khai tử Puppeteer: Xuất PDF 85ms bằng Typst Rust Binary',
    excerpt: 'Tại sao việc khởi tạo Chromium headless để render CV là sự lãng phí RAM tai hại, và cách binary Typst độc lập 35MB cắt giảm 93% độ trễ biên dịch.',
    meta: '2026-09-05 · 8,100 BYTES · RUST / COMPILERS · TÁC GIẢ: KASSA',
    content: `
      <p class="lead">Headless Chrome tiêu tốn 300MB–500MB cho mỗi tab render và mất 1–2 giây để khởi động. Ngược lại, Typst biên dịch các tài liệu layout phức tạp trực tiếp thành vector PDF chuẩn chỉ trong chưa đầy 85 mili-giây.</p>

      <h3>1. So Sánh Bộ Nhớ Dưới Tải Đồng Thời Cao</h3>
      <p>Dưới tải 20 request xuất PDF đồng thời, các instance Chromium ngốn sạch 6GB RAM hệ thống, trong khi worker pool của Typst tiêu thụ chưa tới 250MB tổng cộng.</p>
    `
  },
  {
    id: '6',
    category: 'sys-design',
    categoryLabel: 'Hệ Thống Thời Gian Thực',
    iconName: 'activity',
    index: '06',
    date: '2026-08-28',
    size: '18.9 KB',
    tech: 'CONCURRENCY',
    readTime: '14 PHÚT',
    badgeLabel: 'PHÂN TÍCH SÂU',
    title: 'Lập trình đa luồng Lock-Free thực tế: Stream telemetry không cấp phát bộ nhớ',
    excerpt: 'Hiện thực bộ đệm vòng (ring buffer) đệm cacheline trong Go và C++ để cấp dữ liệu nhịp tim SSE trực tiếp mà không gây dừng Garbage Collection hay xung đột luồng.',
    meta: '2026-08-28 · 18,900 BYTES · CONCURRENCY · TÁC GIẢ: KASSA',
    content: `
      <p class="lead">Xung đột khóa (lock contention) giữa các bộ thu thập telemetry và luồng phát SSE thời gian thực rất dễ gây ra hiện tượng jitter. Dưới đây là thiết kế bộ đệm vòng lock-free một nhà sản xuất - nhiều người tiêu thụ (SPMC).</p>

      <h3>1. Triệt Tiêu Hiện Tượng False Sharing</h3>
      <p>Căn chỉnh các con trỏ theo ranh giới CPU cache line 64-byte bảo đảm các core độc lập không vô hiệu hóa cache L1/L2 của nhau khi cập nhật metric đo đạc.</p>
    `
  }
];

export const RFC_LIST_EN: RFCItem[] = [
  {
    id: 'RFC-001',
    title: 'Bare-Metal Telemetry & SSE Heartbeat Protocol',
    desc: 'Standardizing binary SSE message frames for sub-millisecond CPU/RAM status updates.',
    domain: 'INFRA',
    format: 'MARKDOWN / SPEC',
    size: '42.5 KB',
    url: 'https://github.com/'
  },
  {
    id: 'RFC-002',
    title: 'Harvard 1-Column ATS Typst Template Source',
    desc: 'Production Typst CLI source code with guaranteed /ToUnicode CMap coordinate parseability.',
    domain: 'ATS_ENGINE',
    format: 'TYPST SOURCE',
    size: '12.8 KB',
    url: 'https://github.com/'
  },
  {
    id: 'RFC-003',
    title: 'ONNX INT8 Quantization Script (bge-small-en-v1.5)',
    desc: 'Converts 384-dimensional dense transformer weights into 70MB CPU-optimized INT8 runtime.',
    domain: 'AI_PIPELINE',
    format: 'PYTHON / ONNX',
    size: '8.4 KB',
    url: 'https://github.com/'
  },
  {
    id: 'RFC-004',
    title: '8GB Bare-Metal Docker Compose Production Stack',
    desc: 'Complete compose manifest for Redpanda, Meilisearch, pgvector, and Next.js under cgroup v2.',
    domain: 'DOCKER',
    format: 'YAML CONFIG',
    size: '5.2 KB',
    url: 'https://github.com/'
  }
];

export const RFC_LIST_VI: RFCItem[] = [
  {
    id: 'RFC-001',
    title: 'Giao Thức Telemetry Bare-Metal & Nhịp Tim SSE',
    desc: 'Chuẩn hóa khung bản tin nhịp tim SSE nhị phân cho cập nhật trạng thái CPU/RAM dưới 1 mili-giây.',
    domain: 'HẠ_TẦNG',
    format: 'MARKDOWN / ĐẶC TẢ',
    size: '42.5 KB',
    url: 'https://github.com/'
  },
  {
    id: 'RFC-002',
    title: 'Mã Nguồn Mẫu CV Typst 1 Cột Chuẩn Harvard ATS',
    desc: 'Mã nguồn Typst CLI hoàn chỉnh với cam kết độ khả phân tích tọa độ /ToUnicode CMap tuyệt đối.',
    domain: 'BỘ_MÁY_ATS',
    format: 'MÃ NGUỒN TYPST',
    size: '12.8 KB',
    url: 'https://github.com/'
  },
  {
    id: 'RFC-003',
    title: 'Script Lượng Tử Hóa ONNX INT8 (bge-small-en-v1.5)',
    desc: 'Chuyển đổi trọng số transformer 384 chiều thành runtime INT8 70MB tối ưu hóa cho CPU.',
    domain: 'PIPELINE_AI',
    format: 'PYTHON / ONNX',
    size: '8.4 KB',
    url: 'https://github.com/'
  },
  {
    id: 'RFC-004',
    title: 'Stack Docker Compose Bare-Metal 8GB Production',
    desc: 'Cấu hình hoàn chỉnh cho Redpanda, Meilisearch, pgvector và Next.js dưới cgroup v2.',
    domain: 'DOCKER',
    format: 'CẤU HÌNH YAML',
    size: '5.2 KB',
    url: 'https://github.com/'
  }
];

export const ARTICLES: Article[] = ARTICLES_EN;
export const RFC_LIST: RFCItem[] = RFC_LIST_EN;

export function getArticles(locale: string = 'en'): Article[] {
  return locale === 'vi' ? ARTICLES_VI : ARTICLES_EN;
}

export function getArticleById(id: string, locale: string = 'en'): Article | undefined {
  const articles = getArticles(locale);
  return articles.find((a) => a.id === id);
}

export function getRfcList(locale: string = 'en'): RFCItem[] {
  return locale === 'vi' ? RFC_LIST_VI : RFC_LIST_EN;
}
