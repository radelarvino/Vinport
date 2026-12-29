import { Language, SectionDefinition } from './types';

export const SECTIONS: SectionDefinition[] = [
  { cell: 1, id: 'beranda', label: { id: 'Beranda', en: 'Home' }, shortLabel: { id: 'Beranda', en: 'Home' } },
  { cell: 2, id: 'tentang', label: { id: 'Tentang', en: 'About' }, shortLabel: { id: 'Tentang', en: 'About' } },
  { cell: 3, id: 'motivasi', label: { id: 'Motivasi', en: 'Motivation' }, shortLabel: { id: 'Motivasi', en: 'Why' } },
  { cell: 4, id: 'spesialisasi', label: { id: 'Spesialisasi', en: 'Specialization' }, shortLabel: { id: 'Fokus', en: 'Focus' } },
  { cell: 5, id: 'tech-stack', label: { id: 'Tech stack', en: 'Tech stack' }, shortLabel: { id: 'Stack', en: 'Stack' } },
  { cell: 6, id: 'portofolio', label: { id: 'Portofolio', en: 'Portfolio' }, shortLabel: { id: 'Karya', en: 'Work' } },
  { cell: 7, id: 'perjalanan', label: { id: 'Perjalanan', en: 'Journey' }, shortLabel: { id: 'Jejak', en: 'Journey' } },
  { cell: 8, id: 'kontak', label: { id: 'Kontak', en: 'Contact' }, shortLabel: { id: 'Kontak', en: 'Contact' } },
];

export const COPY: Record<
  Language,
  {
    skipToContent: string;
    nav: {
      about: string;
      work: string;
      contact: string;
      pauseMotion: string;
      resumeMotion: string;
      lightMode: string;
      darkMode: string;
      openMenu: string;
      closeMenu: string;
      languageLabel: string;
    };
    cellMap: {
      heading: string;
      hint: string;
      cellWord: string;
      activeSuffix: string;
    };
    hero: {
      kicker: string;
      title: string;
      subtitle: string;
      primaryCta: string;
      secondaryCta: string;
      tesseractCaption: string;
      tesseractAria: string;
      fallbackLabel: string;
    };
    about: {
      title: string;
      bio: string;
      educationLabel: string;
      educationValue: string;
      focusLabel: string;
      focusValue: string;
      availabilityLabel: string;
      availabilityValue: string;
      photoNote: string;
      downloadCv: string;
    };
    motivation: {
      title: string;
      statement: string;
      principles: { title: string; body: string }[];
    };
    specialization: {
      title: string;
      intro: string;
      viewRelated: string;
      items: {
        tier: string;
        field: string;
        proof: string;
        targetCategory: 'front-end' | 'ui-ux' | 'full-stack';
      }[];
    };
    techStack: {
      title: string;
      intro: string;
      noPercentNote: string;
      exploringLabel: string;
      exploringNote: string;
      layers: {
        depth: string;
        categories: {
          name: string;
          items: string[];
        }[];
      }[];
      exploringItems: string[];
    };
    portfolio: {
      title: string;
      intro: string;
      filters: {
        all: string;
        'front-end': string;
        'ui-ux': string;
        'full-stack': string;
      };
      featuredLabel: string;
      roleLabel: string;
      statusLabel: string;
      demoButton: string;
      codeButton: string;
      caseStudyButton: string;
      emptyState: string;
      modal: {
        close: string;
        problem: string;
        designProcess: string;
        technicalChallenges: string;
        solution: string;
        result: string;
        highlights: string;
        stack: string;
      };
    };
    journey: {
      title: string;
      intro: string;
      honestyNote: string;
      entries: {
        period: string;
        type: string;
        title: string;
        detail: string;
      }[];
    };
    contact: {
      title: string;
      intro: string;
      nameLabel: string;
      namePlaceholder: string;
      emailLabel: string;
      emailPlaceholder: string;
      messageLabel: string;
      messagePlaceholder: string;
      honeypotLabel: string;
      submitIdle: string;
      submitLoading: string;
      submitSent: string;
      privacyNote: string;
      directLinksTitle: string;
      githubLabel: string;
      cvLabel: string;
      pendingLinksNote: string;
      errors: {
        required: string;
        invalidEmail: string;
        tooShort: string;
        generic: string;
        rateLimited: string;
      };
      successMessage: string;
    };
    footer: {
      rights: string;
      backToTop: string;
    };
    notFound: {
      code: string;
      title: string;
      body: string;
      backHome: string;
    };
  }
> = {
  id: {
    skipToContent: 'Lewati ke konten utama',
    nav: {
      about: 'Tentang',
      work: 'Karya',
      contact: 'Kontak',
      pauseMotion: 'Jeda animasi',
      resumeMotion: 'Putar animasi',
      lightMode: 'Mode terang',
      darkMode: 'Mode gelap',
      openMenu: 'Buka menu',
      closeMenu: 'Tutup menu',
      languageLabel: 'Ganti bahasa',
    },
    cellMap: {
      heading: 'Peta 8 sel',
      hint: 'Pilih sel untuk berpindah bagian',
      cellWord: 'Sel',
      activeSuffix: 'aktif',
    },
    hero: {
      kicker: 'Radel A. · Web Developer',
      title: 'Web developer yang membuat antarmuka terasa hidup',
      subtitle:
        'Pengembang web yang fokus merancang antarmuka interaktif, cepat, dan nyaman dipakai di ponsel maupun desktop.',
      primaryCta: 'Lihat karya',
      secondaryCta: 'Lihat CV',
      tesseractCaption: 'Tesseract 4D · Proyeksi otonom 16 titik & 32 garis',
      tesseractAria: 'Visualisasi kubus empat dimensi tesseract yang berputar secara otonom',
      fallbackLabel: 'Proyeksi statis tesseract 4 dimensi',
    },
    about: {
      title: 'Tentang',
      bio: 'Halo, saya Radel A., seorang mahasiswa Informatika dan pengembang web. Saya merancang antarmuka interaktif yang rapi, ringan, dan nyaman digunakan di ponsel maupun desktop.',
      educationLabel: 'Latar belakang',
      educationValue: 'Informatika · Pengembangan Web & UI/UX',
      focusLabel: 'Fokus utama',
      focusValue: 'Front-end interaktif, UI/UX design, integrasi data web',
      availabilityLabel: 'Privasi publik',
      availabilityValue: 'Profil semi-anonim — identitas lengkap & kontak pribadi dibagikan atas permintaan',
      photoNote: 'Monogram geometris RA digunakan sebagai identitas visual publik.',
      downloadCv: 'Lihat CV',
    },
    motivation: {
      title: 'Motivasi',
      statement:
        'Saya suka web development karena hasilnya bisa dibuka dan dipakai siapa saja lewat satu tautan. Yang saya kejar bukan sekadar web yang berjalan, tetapi web yang cepat, mudah dipahami, dan meninggalkan kesan.',
      principles: [
        {
          title: 'Berpusat pada manusia',
          body: 'Mengadopsi semangat desain yang ramah terhadap perangkat, tema yang nyaman di mata, dan preferensi pengurangan gerak.',
        },
        {
          title: 'Dimensi keempat adalah waktu',
          body: 'Lapisan motion graphics bergerak tenang mengikuti waktu dan guliran tanpa mengganggu keterbacaan konten.',
        },
        {
          title: 'Hanya satu titik fokus',
          body: 'Tesseract hadir sebagai penanda utama; seluruh bagian halaman lain dijaga bersih agar pesan mudah dicerna.',
        },
      ],
    },
    specialization: {
      title: 'Spesialisasi',
      intro: 'Tiga lapisan kemampuan yang saling mendukung dari perancangan antarmuka hingga pengolahan data.',
      viewRelated: 'Lihat proyek terkait',
      items: [
        {
          tier: 'Utama',
          field: 'Front-end interaktif',
          proof: 'Layout responsif, navigasi halus, dan animasi pada undangan digital.',
          targetCategory: 'front-end',
        },
        {
          tier: 'Pendukung',
          field: 'UI/UX design',
          proof: 'Pendekatan Design Thinking, wireframe terstruktur, dan prototype Figma.',
          targetCategory: 'ui-ux',
        },
        {
          tier: 'Pelengkap',
          field: 'Integrasi data',
          proof: 'Menghubungkan antarmuka web dengan Google Apps Script, PHP, dan MySQL.',
          targetCategory: 'full-stack',
        },
      ],
    },
    techStack: {
      title: 'Tech stack',
      intro: 'Disusun berdasarkan kategori dan kedalaman penggunaan tanpa bar persentase.',
      noPercentNote: 'Hanya menampilkan teknologi yang benar-benar dipelajari dan dipakai.',
      exploringLabel: 'Sedang diperdalam',
      exploringNote: 'Terus diasah melalui repositori Next.js, Tailwind CSS, dan basis data cloud.',
      layers: [
        {
          depth: 'Lapisan depan · Antarmuka & pengalaman',
          categories: [
            { name: 'Front-end', items: ['HTML5', 'CSS3', 'JavaScript', 'TypeScript', 'Next.js', 'Tailwind CSS'] },
            { name: 'Desain', items: ['Figma', 'Canva'] },
          ],
        },
        {
          depth: 'Lapisan tengah · Logika, data & publikasi',
          categories: [
            { name: 'Back-end & data', items: ['PHP (MVC)', 'Python (Flask)', 'MySQL', 'PostgreSQL', 'Supabase', 'SQLite', 'Google Apps Script'] },
            { name: 'Publikasi', items: ['GitHub', 'GitHub Pages', 'Vercel'] },
          ],
        },
        {
          depth: 'Lapisan dalam · Dasar jaringan',
          categories: [{ name: 'Jaringan (pelengkap)', items: ['MikroTik', 'Cisco Packet Tracer'] }],
        },
      ],
      exploringItems: ['Prisma ORM', 'Recharts', 'Zod', 'Midtrans API'],
    },
    portfolio: {
      title: 'Portofolio',
      intro: 'Kumpulan repositori nyata dari GitHub (@radelarvino) dan rancangan sistem. Klik kartu untuk membaca studi kasus singkat.',
      filters: {
        all: 'Semua',
        'front-end': 'Front-end',
        'ui-ux': 'UI/UX',
        'full-stack': 'Full-stack',
      },
      featuredLabel: 'Unggulan',
      roleLabel: 'Peran',
      statusLabel: 'Status',
      demoButton: 'Demo',
      codeButton: 'Lihat kode',
      caseStudyButton: 'Baca studi kasus',
      emptyState: 'Belum ada proyek pada kategori ini.',
      modal: {
        close: 'Tutup studi kasus',
        problem: 'Masalah',
        designProcess: 'Proses desain',
        technicalChallenges: 'Tantangan teknis',
        solution: 'Solusi',
        result: 'Hasil',
        highlights: 'Sorotan utama',
        stack: 'Teknologi',
      },
    },
    journey: {
      title: 'Perjalanan',
      intro: 'Garis waktu singkat pendidikan dan tonggak proyek nyata dari GitHub maupun perkuliahan.',
      honestyNote: 'Sertifikat dan catatan organisasi akan ditambahkan setelah daftar final terverifikasi.',
      entries: [
        {
          period: 'Des 2026',
          type: 'GitHub · Next.js',
          title: 'Undangan Instant & Photobox Web',
          detail: 'Merilis platform pembuat undangan online (Next.js 15 + Supabase) serta photobooth web 300 DPI dengan mode kiosk lokal.',
        },
        {
          period: 'Agu 2026',
          type: 'GitHub · Full-stack',
          title: 'Vincode QR, FinSight & Nexa HR',
          detail: 'Membangun utilitas QR Generator/Scanner, dashboard keuangan perusahaan (Next.js + Prisma + PostgreSQL), dan sistem HR Flask.',
        },
        {
          period: 'Jan 2026',
          type: 'GitHub · Python',
          title: 'Project-01 — Restoran TUI',
          detail: 'Aplikasi terminal pencatatan penjualan dan pembelian restoran sebagai proyek akhir Dasar Pemrograman.',
        },
        {
          period: '2025',
          type: 'UI/UX & Web',
          title: 'Undangan digital & Byte Gaming Center',
          detail: 'Membangun undangan interaktif berbasis Google Apps Script serta prototype UI/UX bersama tim 5 orang di Figma.',
        },
        {
          period: '2024',
          type: 'Perancangan sistem',
          title: 'SIAKAD SMK Bakti Jaya',
          detail: 'Analisis proses akademik dan perancangan arsitektur PHP Native MVC dengan basis data MySQL.',
        },
        {
          period: 'Akademik',
          type: 'Studi',
          title: 'Informatika · Pengembangan Perangkat Lunak',
          detail: 'Mendalami pengembangan web, perancangan antarmuka, basis data relasional, serta dasar jaringan komputer.',
        },
      ],
    },
    contact: {
      title: 'Kontak',
      intro: 'Punya pertanyaan, diskusi proyek, atau peluang kolaborasi? Kirim pesan lewat formulir di bawah ini.',
      nameLabel: 'Nama',
      namePlaceholder: 'Nama Anda',
      emailLabel: 'Email',
      emailPlaceholder: 'nama@email.com',
      messageLabel: 'Pesan',
      messagePlaceholder: 'Ceritakan kebutuhan atau pesan Anda secara singkat...',
      honeypotLabel: 'Jangan isi kolom ini',
      submitIdle: 'Kirim pesan',
      submitLoading: 'Mengirim...',
      submitSent: 'Pesan terkirim',
      privacyNote: 'Data yang Anda kirim divalidasi di server dan hanya digunakan untuk membalas pesan Anda.',
      directLinksTitle: 'Tautan & berkas',
      githubLabel: 'GitHub',
      cvLabel: 'Lihat CV (PDF)',
      pendingLinksNote: 'Profil ini bersifat semi-anonim; identitas lengkap dan kontak langsung diberikan setelah pesan diverifikasi.',
      errors: {
        required: 'Mohon lengkapi nama, email, dan pesan.',
        invalidEmail: 'Format alamat email belum valid.',
        tooShort: 'Pesan terlalu singkat. Tulis minimal 10 karakter.',
        generic: 'Pesan gagal dikirim. Silakan coba beberapa saat lagi.',
        rateLimited: 'Terlalu banyak percobaan kirim. Tunggu beberapa menit lalu coba kembali.',
      },
      successMessage: 'Terima kasih! Pesan Anda sudah tersimpan dan siap ditindaklanjuti.',
    },
    footer: {
      rights: 'Radel A. · Portofolio Web Developer',
      backToTop: 'Kembali ke atas',
    },
    notFound: {
      code: '404',
      title: 'Halaman tidak ditemukan',
      body: 'Sel atau tautan yang Anda tuju tidak berada dalam peta portofolio ini.',
      backHome: 'Kembali ke beranda',
    },
  },
  en: {
    skipToContent: 'Skip to main content',
    nav: {
      about: 'About',
      work: 'Work',
      contact: 'Contact',
      pauseMotion: 'Pause motion',
      resumeMotion: 'Resume motion',
      lightMode: 'Light mode',
      darkMode: 'Dark mode',
      openMenu: 'Open menu',
      closeMenu: 'Close menu',
      languageLabel: 'Switch language',
    },
    cellMap: {
      heading: '8-cell map',
      hint: 'Select a cell to jump to a section',
      cellWord: 'Cell',
      activeSuffix: 'active',
    },
    hero: {
      kicker: 'Radel A. · Web Developer',
      title: 'Web developer crafting interfaces that feel alive',
      subtitle:
        'Web developer focused on building interactive, fast, and responsive interfaces across mobile and desktop.',
      primaryCta: 'View work',
      secondaryCta: 'View CV',
      tesseractCaption: '4D Tesseract · Autonomous 16-vertex & 32-edge projection',
      tesseractAria: 'Autonomous four-dimensional tesseract visualization rotating smoothly',
      fallbackLabel: 'Static projection of a 4-dimensional tesseract',
    },
    about: {
      title: 'About',
      bio: 'Hi, I am Radel A., an Informatics student and web developer. I craft interactive interfaces that feel calm, lightweight, and comfortable on both mobile and desktop.',
      educationLabel: 'Background',
      educationValue: 'Informatics · Web Engineering & UI/UX',
      focusLabel: 'Primary focus',
      focusValue: 'Interactive front-end, UI/UX design, web data integration',
      availabilityLabel: 'Public privacy',
      availabilityValue: 'Semi-anonymous profile — full identity & direct contact shared upon request',
      photoNote: 'Geometric RA monogram used as the public visual mark.',
      downloadCv: 'View CV',
    },
    motivation: {
      title: 'Motivation',
      statement:
        'I love web development because anyone can open and use what you build through a single link. I aim for more than a site that works—I build websites that feel fast, clear, and memorable.',
      principles: [
        {
          title: 'Human-centered design',
          body: 'Adapts naturally to screen sizes, eye-friendly themes, and reduced-motion settings.',
        },
        {
          title: 'Time as the fourth dimension',
          body: 'Motion graphics glide calmly with time and scroll without distracting from readability.',
        },
        {
          title: 'One clear focal point',
          body: 'The tesseract carries the visual energy while every content section stays calm and scannable.',
        },
      ],
    },
    specialization: {
      title: 'Specialization',
      intro: 'Three complementary layers spanning interface craft to structured data workflows.',
      viewRelated: 'See related projects',
      items: [
        {
          tier: 'Primary',
          field: 'Interactive front-end',
          proof: 'Responsive layouts, smooth navigation, and cover animations in the digital invitation.',
          targetCategory: 'front-end',
        },
        {
          tier: 'Supporting',
          field: 'UI/UX design',
          proof: 'Design Thinking workflow, structured wireframes, and Figma prototypes.',
          targetCategory: 'ui-ux',
        },
        {
          tier: 'Complementary',
          field: 'Data integration',
          proof: 'Connecting web interfaces with Google Apps Script, PHP, and MySQL.',
          targetCategory: 'full-stack',
        },
      ],
    },
    techStack: {
      title: 'Tech stack',
      intro: 'Grouped by category and depth of use—without arbitrary percentage bars.',
      noPercentNote: 'Lists only tools actually practiced and applied in real coursework or builds.',
      exploringLabel: 'Actively deepening',
      exploringNote: 'Continuously honed across Next.js, Tailwind CSS, and cloud database builds.',
      layers: [
        {
          depth: 'Front layer · Interface & experience',
          categories: [
            { name: 'Front-end', items: ['HTML5', 'CSS3', 'JavaScript', 'TypeScript', 'Next.js', 'Tailwind CSS'] },
            { name: 'Design', items: ['Figma', 'Canva'] },
          ],
        },
        {
          depth: 'Middle layer · Logic, data & publishing',
          categories: [
            { name: 'Back-end & data', items: ['PHP (MVC)', 'Python (Flask)', 'MySQL', 'PostgreSQL', 'Supabase', 'SQLite', 'Google Apps Script'] },
            { name: 'Publishing', items: ['GitHub', 'GitHub Pages', 'Vercel'] },
          ],
        },
        {
          depth: 'Inner layer · Networking fundamentals',
          categories: [{ name: 'Networking (supporting)', items: ['MikroTik', 'Cisco Packet Tracer'] }],
        },
      ],
      exploringItems: ['Prisma ORM', 'Recharts', 'Zod', 'Midtrans API'],
    },
    portfolio: {
      title: 'Portfolio',
      intro: 'Real repositories synced from GitHub (@radelarvino) alongside academic designs. Select any card to read the concise case study.',
      filters: {
        all: 'All',
        'front-end': 'Front-end',
        'ui-ux': 'UI/UX',
        'full-stack': 'Full-stack',
      },
      featuredLabel: 'Featured',
      roleLabel: 'Role',
      statusLabel: 'Status',
      demoButton: 'Demo',
      codeButton: 'View code',
      caseStudyButton: 'Read case study',
      emptyState: 'No projects in this category yet.',
      modal: {
        close: 'Close case study',
        problem: 'Problem',
        designProcess: 'Design process',
        technicalChallenges: 'Technical challenges',
        solution: 'Solution',
        result: 'Outcome',
        highlights: 'Key highlights',
        stack: 'Technologies',
      },
    },
    journey: {
      title: 'Journey',
      intro: 'A concise timeline of education and real project milestones across GitHub and university work.',
      honestyNote: 'Certificates and organization roles will be added once verified by the owner.',
      entries: [
        {
          period: 'Dec 2026',
          type: 'GitHub · Next.js',
          title: 'Undangan Instant & Photobox Web',
          detail: 'Shipped an online invitation builder (Next.js 15 + Supabase) and a 300 DPI browser photobooth with standalone kiosk mode.',
        },
        {
          period: 'Aug 2026',
          type: 'GitHub · Full-stack',
          title: 'Vincode QR, FinSight & Nexa HR',
          detail: 'Built a client-side QR generator/scanner, company financial dashboard (Next.js + Prisma + PostgreSQL), and Flask HR system.',
        },
        {
          period: 'Jan 2026',
          type: 'GitHub · Python',
          title: 'Project-01 — Restaurant TUI',
          detail: 'Terminal sales and purchasing app created as a Programming Fundamentals capstone project.',
        },
        {
          period: '2025',
          type: 'UI/UX & Web',
          title: 'Digital invitation & Byte Gaming Center',
          detail: 'Built a Google Apps Script wedding invitation and led Figma UI/UX prototyping with a 5-member team.',
        },
        {
          period: '2024',
          type: 'System design',
          title: 'SMK Bakti Jaya Academic System',
          detail: 'Analyzed academic workflows and designed a PHP Native MVC architecture backed by MySQL.',
        },
        {
          period: 'Academic',
          type: 'Studies',
          title: 'Informatics · Software Engineering',
          detail: 'Studying web engineering, interface design, relational databases, and computer networking basics.',
        },
      ],
    },
    contact: {
      title: 'Contact',
      intro: 'Interested in collaborating or discussing a build? Send a message below.',
      nameLabel: 'Name',
      namePlaceholder: 'Your name',
      emailLabel: 'Email',
      emailPlaceholder: 'you@email.com',
      messageLabel: 'Message',
      messagePlaceholder: 'Share a short note about your project or inquiry...',
      honeypotLabel: 'Leave this field empty',
      submitIdle: 'Send message',
      submitLoading: 'Sending...',
      submitSent: 'Message sent',
      privacyNote: 'Submitted details are validated on the server and used strictly to reply to your message.',
      directLinksTitle: 'Links & document',
      githubLabel: 'GitHub',
      cvLabel: 'View CV (PDF)',
      pendingLinksNote: 'This profile is semi-anonymous; full identity and direct contact details are provided upon request.',
      errors: {
        required: 'Please complete your name, email, and message.',
        invalidEmail: 'Please enter a valid email address.',
        tooShort: 'Message is too short. Please write at least 10 characters.',
        generic: 'Failed to send your message. Please try again shortly.',
        rateLimited: 'Too many submissions. Please wait a few minutes before trying again.',
      },
      successMessage: 'Thank you! Your message has been saved safely.',
    },
    footer: {
      rights: 'Radel A. · Web Developer Portfolio',
      backToTop: 'Back to top',
    },
    notFound: {
      code: '404',
      title: 'Page not found',
      body: 'The cell or URL you opened is not part of this portfolio map.',
      backHome: 'Back to home',
    },
  },
};
