import { Book, UserStats } from '../types';
import contentPart1 from './content-part1.json';
import contentPart2 from './content-part2.json';
import contentPart3 from './content-part3.json';

export const initialUserStats: UserStats = {
  streakDays: 0,
  lastReadDate: '',
  dailyGoalMinutes: 15,
  todayMinutesRead: 0,
  monthlyChallengeGoal: 4,
  completedBooksThisMonth: 0,
  xpPoints: 0,
  level: 1,
};

const catalogBase: Book[] = [
  {
    id: 1,
    title: 'عادات اتمی',
    author: 'جیمز کلیر',
    cover: '',
    accentColor: '#3B82F6',
    category: 'خودسازی',
    tags: ['عادت', 'تغییر رفتار', 'تمرکز', 'بهره‌وری'],
    readTime: '۱۵ دقیقه',
    rating: 4.9,
    publishYear: 2018,
    isFavorite: true,
    isRead: false,
    isPurchased: true,
    isDownloaded: true,
    isWantToRead: true,
    isTrending: true,
    isEditorChoice: true,
    isClassic: true,
    isNew: false,
    price: 0,
    progress: 0.35,
    isBookOfDay: true,
    summary: 'چگونه با ایجاد تغییرات کوچک و به‌ظاهر ناچیز در عادات روزمره، به دستاوردهای شگفت‌انگیز و پایدار برسیم.',
    keyPoints: [
      'تمرکز روی سیستم‌ها به جای اهداف کوتاه‌مدت',
      'قانون ۱٪ بهتر شدن هر روز و اثر مرکب عادات در گذر زمان',
      'چهار قانون طلایی تغییر رفتار: آشکار، جذاب، ساده و رضایت‌بخش',
      'طراحی بهینه محیط فیزیکی برای کاهش اصطکاک کارهای خوب'
    ],
    chapters: [
      {
        id: 1,
        title: 'فصل اول: قدرت شگفت‌انگیز عادات کوچک',
        content: `سرنوشت و موفقیت نهایی شما نتیجه‌ی تصمیمات لحظه‌ای بزرگ نیست، بلکه بازتاب عادات روزمره و انتخاب‌های به ظاهر بی‌اهمیت شماست. اگر هر روز فقط ۱ درصد بهتر شوید، در پایان یک سال ۳۷ برابر رشد خواهید کرد. برعکس، اگر هر روز ۱ درصد پسرفت کنید، تقریباً تمام توانمندی‌های خود را از دست خواهید داد.

عادات مانند بهره مرکب برای خودبهبودی عمل می‌کنند. در آغاز، تغییرات تقریباً نامحسوس هستند، اما با گذشت ماه‌ها و سال‌ها تفاوت عظیمی خلق می‌شود. چالش اصلی در آغاز این است که نتایج اولیه در پسِ «دره ناامیدی» پنهان می‌مانند؛ جایی که تلاش می‌کنید اما هنوز ثمره‌ای آشکار نمی‌بینید.`
      },
      {
        id: 2,
        title: 'فصل دوم: تغییر هویت به جای تغییر نتیجه',
        content: `بسیاری از مردم تلاش می‌کنند با تغییر نتایج (مانند کم کردن ۱۰ کیلوگرم وزن) رفتار خود را عوض کنند. اما پایدارترین تغییر، تغییری است که بر پایه‌ی هویت شکل می‌گیرد.

به جای اینکه بگویید «من در حال ترک سیگار هستم»، بگویید «من فردی سیگاری نیستم». هر کنش و عادتی که در طول روز انجام می‌دهید، در واقع رأیی است که به هویت آینده خود می‌دهید. اگر ۵ صفحه کتاب بخوانید، به هویت کتاب‌خوان بودن خود رأی داده‌اید.`
      },
      {
        id: 3,
        title: 'فصل سوم: چهار قانون طلایی تغییر رفتار',
        content: `برای ایجاد یک عادت جدید، از این چهار گام استفاده کنید:
۱. آن را آشکار کنید (نشانه): زمان، مکان و نشانه‌های محیطی را صریح مشخص کنید.
۲. آن را جذاب کنید (تمایل): انجام کار را با کارهایی که دوست دارید تلفیق کنید.
۳. آن را ساده کنید (پاسخ): مقاومت و اصطکاک شروع کار را کاهش دهید (قانون دو دقیقه).
۴. آن را رضایت‌بخش کنید (پاداش): پاداش‌های فوری و حسی برای خود در نظر بگیرید.`
      }
    ],
  },
  {
    id: 2,
    title: 'فکر کردن سریع و آهسته',
    author: 'دانیل کانمن',
    cover: '',
    accentColor: '#10B981',
    category: 'روان‌شناسی',
    tags: ['تصمیم‌گیری', 'سوگیری شناختی', 'ذهن', 'تفکر'],
    readTime: '۲۵ دقیقه',
    rating: 4.8,
    publishYear: 2011,
    isFavorite: false,
    isRead: false,
    isPurchased: true,
    isDownloaded: false,
    isWantToRead: true,
    isTrending: false,
    isEditorChoice: true,
    isClassic: true,
    isNew: false,
    price: 0,
    progress: 0,
    summary: 'کانمن برنده نوبل اقتصاد، دو سیستم تفکر انسان را بررسی می‌کند: سیستم ۱ سریع و شهودی و سیستم ۲ آهسته و تحلیلی.',
    keyPoints: [
      'دو سیستم تفکر: سیستم ۱ (سریع و ناخودآگاه) و سیستم ۲ (آهسته و متمرکز)',
      'سوگیری‌های شناختی متداول مانند خطای لنگراندازی و در دسترس بودن',
      'اعتماد به نفس بیش از حد و توهم درک گذشته',
      'نظریه چشم‌انداز و واکنش نامتقارن به سود و زیان'
    ],
    chapters: [
      {
        id: 1,
        title: 'سیستم ۱ و سیستم ۲ در مغز',
        content: `ذهن انسان توسط دو بازیگر اصلی هدایت می‌شود:
سیستم ۱ به صورت خودکار و بسیار سریع، بدون تلاش یا با تلاشی ناچیز و بدون حس کنترل ارادی عمل می‌کند. مثلاً تشخیص خشم در چهره یک شخص یا پاسخ به ۲ ضرب‌در ۲.
سیستم ۲ نیازمند تخصیص توجه و تمرکز است. مانند حل یک مسئله ریاضی پیچیده یا پارک دوبل در کوچه‌ای باریک. سیستم ۲ کند و تنبل است و ترجیح می‌دهد کنترل را به سیستم ۱ واگذار کند.`
      },
      {
        id: 2,
        title: 'خطاهای شناختی و سوگیری‌ها',
        content: `یکی از بزرگ‌ترین خطاهای فکری «سوگیری لنگراندازی» است؛ جایی که ذهن انسان نخستین داده یا عدد دریافتی را مبنا قرار می‌دهد و قضاوت‌های بعدی را حول آن شکل می‌دهد. سوگیری دیگر «در دسترس بودن» است؛ ما احتمال وقوع حوادثی را که سریع‌تر به یاد می‌آوریم بسیار بالاتر از واقعیت ارزیابی می‌کنیم.`
      }
    ],
  },
  {
    id: 3,
    title: 'قدرت الان',
    author: 'اکهارت تول',
    cover: '',
    accentColor: '#EF4444',
    category: 'معنویت',
    tags: ['حضور در لحظه', 'آرامش', 'ذهن‌آگاهی', 'زندگی'],
    readTime: '۲۰ دقیقه',
    rating: 4.6,
    publishYear: 1999,
    isFavorite: false,
    isRead: false,
    isPurchased: true,
    isDownloaded: false,
    isWantToRead: false,
    isTrending: false,
    isEditorChoice: false,
    isClassic: true,
    isNew: false,
    price: 0,
    progress: 0,
    summary: 'راهنمایی معنوی برای رهایی از اضطراب گذشته و آینده و درک آرامش شگرف حضور در لحظه حال.',
    keyPoints: [
      'زندگی واقعی فقط و فقط در لحظه «اکنون» جریان دارد',
      'شما افکار خود نیستید؛ شما ناظر و شاهدی بر افکار خود هستید',
      'درک جسم درونی و ارتباط با آگاهی نامحدود',
      'پذیرش و تسلیم فعال در برابر حقیقت آنچه هست'
    ],
    chapters: [
      {
        id: 1,
        title: 'تو ذهن خود نیستی',
        content: `بزرگ‌ترین مانع برای تجربه آرامش و روشنگری، این توهم است که شما همان ذهن و افکارتان هستید. این جریان بی‌وقفه نشخوار ذهنی انرژی روانی را تحلیل می‌برد. لحظه‌ای که بتوانید به عنوان یک تماشاگر بی‌طرف به نجوای ذهن خود گوش دهید، سطح جدیدی از آگاهی در وجود شما بیدار می‌شود.`
      },
      {
        id: 2,
        title: 'رهایی از زمان روانشناختی',
        content: `زمان گذشته به شما هویت خیالی می‌بخشد و آینده وعده نجات و رضایت می‌دهد؛ اما هر دوی این‌ها توهماتی ذهنی هستند. هیچ چیز تاکنون در گذشته اتفاق نیفتاده، بلکه در لحظه حال رخ داده است. تنها چیزی که واقعاً در اختیار دارید، همین اکنونِ بی‌پایان است.`
      }
    ],
  },
  {
    id: 4,
    title: 'اصول',
    author: 'ری دالیو',
    cover: '',
    accentColor: '#8B5CF6',
    category: 'کسب‌وکار',
    tags: ['رهبری', 'تصمیم‌گیری', 'مدیریت', 'موفقیت'],
    readTime: '۳۰ دقیقه',
    rating: 4.7,
    publishYear: 2017,
    isFavorite: false,
    isRead: false,
    isPurchased: true,
    isDownloaded: false,
    isWantToRead: false,
    isTrending: false,
    isEditorChoice: true,
    isClassic: true,
    isNew: false,
    price: 0,
    progress: 0.9,
    summary: 'ری دالیو بنیان‌گذار بریج‌واتر، اصول زیستی و کاری خود در تصمیم‌گیری‌های پیچیده بازار و مدیریت سازمان را تشریح می‌کند.',
    keyPoints: [
      'شفافیت رادیکال و صداقت بی‌پرده در کار تیمی',
      'پذیرش واقعیت به عنوان مبنای تمام پیشرفت‌ها',
      'فرآیند ۵ مرحله‌ای رسیدن به خواسته‌ها در زندگی',
      'شایسته‌سالاری در ایده‌ها به جای اتکا به مقام و رتبه'
    ],
    chapters: [
      {
        id: 1,
        title: 'پذیرش واقعیت و برخورد با آن',
        content: `هیچ چیز مهم‌تر از درک نحوه عملکرد واقعیت و تطبیق با آن نیست. درد به علاوه تأمل و یادگیری مساوی است با پیشرفت. اشتباهات اجتناب‌ناپذیرند، اما تکرار کورکورانه اشتباهات نابخشودنی است. انسان‌های موفق کسانی هستند که مشتاقانه به دنبال کشف ضعف‌های خود می‌روند.`
      }
    ],
  },
  {
    id: 5,
    title: 'انسان در جستجوی معنی',
    author: 'ویکتور فرانکل',
    cover: '',
    accentColor: '#D97706',
    category: 'روان‌شناسی',
    tags: ['معنای زندگی', 'رنج', 'امید', 'روان‌شناسی'],
    readTime: '۱۸ دقیقه',
    rating: 4.9,
    publishYear: 1946,
    isFavorite: true,
    isRead: true,
    isPurchased: true,
    isDownloaded: true,
    isWantToRead: false,
    isTrending: true,
    isEditorChoice: true,
    isClassic: true,
    isNew: false,
    price: 0,
    progress: 1.0,
    summary: 'خاطرات فرانکل در اردوگاه‌های کار اجباری و چگونگی پیدا کردن معنای زندگی در دل تاریک‌ترین لحظات بشری.',
    keyPoints: [
      'هر کس چرایی برای زیستن داشته باشد، با هر چگونه‌ای خواهد ساخت',
      'آخرین آزادی انسان: انتخاب نگرش در هر شرایط مفروض',
      'معنا در کار خلاقانه، عشق ورزیدن و پذیرش شجاعانه رنج شکل می‌گیرد'
    ],
    chapters: [
      {
        id: 1,
        title: 'تجارب اردوگاه کار اجباری',
        content: `آنچه انسان را در اسارت زنده نگاه می‌داشت، توان بدنی صرف نبود، بلکه چشم‌اندازی به آینده و دلیلی برای ادامه حیات بود. وقتی همه چیز از انسان سلب می‌شود، تنها یک آزادی باقی می‌ماند: تصمیم‌گیری درباره اینکه چگونه نسبت به سرنوشت خود رفتار کند.`
      }
    ],
  },
  {
    id: 6,
    title: 'کار عمیق',
    author: 'کال نیوپورت',
    cover: '',
    accentColor: '#0EA5E9',
    category: 'کسب‌وکار',
    tags: ['تمرکز', 'بهره‌وری', 'کار', 'حواس‌پرتی'],
    readTime: '۲۲ دقیقه',
    rating: 4.8,
    publishYear: 2016,
    isFavorite: false,
    isRead: false,
    isPurchased: true,
    isDownloaded: false,
    isWantToRead: true,
    isTrending: true,
    isEditorChoice: true,
    isClassic: false,
    isNew: false,
    price: 0,
    progress: 0,
    summary: 'راهنمایی برای تمرکز بدون حواس‌پرتی در دنیایی پر از شلوغی‌های دیجیتال و خلق ارزش‌های تکرارنشدنی.',
    keyPoints: [
      'کار عمیق مهارتی نادر و در عین حال فوق‌العاده ارزشمند است',
      'حواس‌پرتی‌های دیجیتال ساختار عصبی تمرکز را تخریب می‌کنند',
      'قوانین ۴ گانه: عمیق کار کردن، پذیرش کسالت، دوری از شبکه‌های اجتماعی و کاهش کارهای سطحی'
    ],
    chapters: [
      {
        id: 1,
        title: 'ایده کار عمیق و ارزش آن',
        content: `کار عمیق یعنی فعالیت‌های حرفه‌ای که در حالت تمرکز کامل و بدون حواس‌پرتی انجام می‌شوند و توانایی‌های شناختی شما را به نهایت می‌رسانند. این تلاش‌ها ارزش جدیدی می‌آفرینند، مهارت شما را بهبود می‌بخشند و تکرار آنها توسط دیگران دشوار است.`
      }
    ],
  },
  {
    id: 7,
    title: 'انسان خردمند (Sapiens)',
    author: 'یووال نوح هراری',
    cover: '',
    accentColor: '#E11D48',
    category: 'تاریخ',
    tags: ['انسان', 'تمدن', 'تاریخ بشر', 'جامعه'],
    readTime: '۲۸ دقیقه',
    rating: 4.9,
    publishYear: 2014,
    isFavorite: false,
    isRead: false,
    isPurchased: true,
    isDownloaded: false,
    isWantToRead: true,
    isTrending: true,
    isEditorChoice: true,
    isClassic: true,
    isNew: false,
    price: 0,
    progress: 0,
    summary: 'روایت تاریخ مختصر بشر از پیدایش در آفریقا، انقلاب شناختی، انقلاب کشاورزی و ساختن امپراتوری‌ها تا عصر هوش مصنوعی.',
    keyPoints: [
      'انقلاب شناختی و قدرت یگانه هوموساپینس در باور به روایت‌ها و خیالات جمعی',
      'پول، دین و امپراتوری به عنوان بزرگ‌ترین نیروهای وحدت‌بخش تاریخ',
      'آیا انقلاب کشاورزی بزرگ‌ترین تله تاریخ بشر بود؟',
      'آینده گونه انسان و ادغام با فناوری و بیوتکنولوژی'
    ],
    chapters: [
      {
        id: 1,
        title: 'قدرت تخیل مشترک',
        content: `تنها دلیلی که انسان توانست در گروه‌های میلیونی با یکدیگر همکاری کند این بود که می‌توانست به چیزهایی که وجود عینی ندارند (مانند پول، شرکت‌ها، ملت‌ها و قوانین حقوقی) ایمان بیاورد. هیچ شامپانزه‌ای با وعده موز در بهشت موزش را به شامپانزه دیگر نمی‌دهد، اما انسان‌ها برای باورهای انتزاعی جان‌فشانی می‌کنند.`
      }
    ],
  },
  {
    id: 8,
    title: 'اثر مرکب',
    author: 'دارن هاردی',
    cover: '',
    accentColor: '#16A34A',
    category: 'خودسازی',
    tags: ['عادت', 'موفقیت', 'رشد شخصی', 'انتخاب‌های کوچک'],
    readTime: '۱۶ دقیقه',
    rating: 4.8,
    publishYear: 2010,
    isFavorite: false,
    isRead: false,
    isPurchased: true,
    isDownloaded: false,
    isWantToRead: false,
    isTrending: true,
    isEditorChoice: false,
    isClassic: true,
    isNew: false,
    price: 0,
    progress: 0,
    summary: 'سیستمی عملی برای رسیدن به اهداف بزرگ با تکیه بر تصمیمات هوشمندانه، کوچک و مداوم در طول زمان.',
    keyPoints: [
      'فرمول اثر مرکب: انتخاب‌های کوچک + ثبات قدم + زمان = تفاوت‌های چشمگیر',
      'هیچ راه میانبر یا کلید جادویی وجود ندارد؛ قدرت در کارهای روزمره پنهان است',
      'رهگیری و ثبت مکتوب رفتارهای روزانه برای تسلط بر ناخودآگاه',
      'تکانش بزرگ (Big Mo): سخت‌ترین بخش شروع است، سپس جریان شما را جلو می‌برد'
    ],
    chapters: [
      {
        id: 1,
        title: 'اثر مرکب در عمل',
        content: `شما هرگز متوجه یک تصمیم ساده مثل نخوردن یک دسر یا خواندن ۱۰ صفحه کتاب در یک روز نخواهید شد. اما بعد از ۲۷ یا ۳۱ ماه، تفاوت کسی که هر روز یک انتخاب هوشمندانه انجام داده با کسی که غفلت کرده، مانند فاصله زمین تا آسمان است.`
      }
    ],
  },
  {
    id: 9,
    title: 'باشگاه ۵ صبحی‌ها',
    author: 'رابین شارما',
    cover: '',
    accentColor: '#F59E0B',
    category: 'خودسازی',
    tags: ['صبح', 'روتین', 'انرژی', 'رشد شخصی'],
    readTime: '۱۷ دقیقه',
    rating: 4.6,
    publishYear: 2018,
    isFavorite: false,
    isRead: false,
    isPurchased: true,
    isDownloaded: false,
    isWantToRead: true,
    isTrending: false,
    isEditorChoice: false,
    isClassic: false,
    isNew: true,
    price: 0,
    progress: 0,
    summary: 'مالکیت صبح‌هایتان را به دست بگیرید تا زندگی‌تان متحول شود. فرمول ۲۰-۲۰-۲۰ برای ساعات آغازین روز.',
    keyPoints: [
      'ساعت پیروزی (۵ تا ۶ صبح) و ترشح دوپامین و سروتونین',
      'فرمول ۲۰-۲۰-۲۰: ۲۰ دقیقه ورزش سنگین، ۲۰ دقیقه تفکر و نیایش، ۲۰ دقیقه یادگیری',
      'حکومت بر چهار امپراتوری درونی: ذهن، قلب، جسم و روح',
      'قانون ۶۶ روز برای تثبیت عادات خارق‌العاده'
    ],
    chapters: [
      {
        id: 1,
        title: 'قانون ساعت پیروزی',
        content: `وقتی قبل از طلوع آفتاب بیدار می‌شوید، ذهن شما در آرام‌ترین و زلال‌ترین حالت خود است. در این ساعت دنیا هنوز در خواب است و هیچ حواس‌پرتی یا پیامی آرامش شما را مختل نمی‌کند. این زمان اختصاصی برای بازسازی توانمندی‌های درونی شماست.`
      }
    ],
  },
  {
    id: 10,
    title: 'شجاعت بی‌علاقگی (جسارت دوست‌نداشته‌شدن)',
    author: 'ایچیرو کیشیمی',
    cover: '',
    accentColor: '#6366F1',
    category: 'فلسفه',
    tags: ['روابط', 'آزادی', 'خودشناسی', 'فلسفه زندگی'],
    readTime: '۲۴ دقیقه',
    rating: 4.8,
    publishYear: 2019,
    isFavorite: false,
    isRead: false,
    isPurchased: true,
    isDownloaded: false,
    isWantToRead: true,
    isTrending: true,
    isEditorChoice: true,
    isClassic: false,
    isNew: true,
    price: 0,
    progress: 0,
    summary: 'گفتگوی عمیق میان یک فیلسوف و یک جوان بر پایه روان‌شناسی آلفرد آدلر درباره رهایی از قضاوت‌های دیگران و کشف آزادی واقعی.',
    keyPoints: [
      'جداسازی وظایف: تشخیص اینکه چه چیزی وظیفه شماست و چه چیزی وظیفه دیگران',
      'گذشته تعیین‌کننده آینده شما نیست؛ شما هدفمندانه به تجارب گذشته معنا می‌دهید',
      'تمام مشکلات بشر ریشه در روابط بین‌فردی دارد',
      'شجاعت معمولی بودن و زیستن در همین لحظه به مثابه رقصیدن'
    ],
    chapters: [
      {
        id: 1,
        title: 'تفکیک وظایف و رهایی',
        content: `شما برای برآورده کردن انتظارات دیگران زندگی نمی‌کنید و دیگران نیز برای برآورده کردن انتظارات شما زندگی نمی‌کنند. وقتی یاد بگیرید وظایف خود را از وظایف دیگران جدا کنید، بخش عظیمی از تعارضات، احساس گناه و سنگینی‌های روانی از دوش شما برداشته می‌شود.`
      }
    ]
  }
  ,
  ...([
    [11, 'هنر شفاف اندیشیدن', 'رولف دوبلی', '#0F766E', 'روان‌شناسی', ['خطای ذهنی', 'تصمیم‌گیری', 'تفکر', 'سوگیری'], 2011, true, false],
    [12, 'روان‌شناسی پول', 'مورگان هاوزل', '#15803D', 'مالی', ['پول', 'سرمایه‌گذاری', 'رفتار مالی', 'ثروت'], 2020, true, true],
    [13, 'پدر پولدار، پدر بی‌پول', 'رابرت کیوساکی', '#B45309', 'مالی', ['پول', 'دارایی', 'سرمایه‌گذاری', 'آموزش مالی'], 1997, false, true],
    [14, 'آیین دوست‌یابی', 'دیل کارنگی', '#DB2777', 'روابط و ارتباط', ['روابط', 'ارتباط', 'دوستی', 'تأثیرگذاری'], 1936, false, true],
    [15, 'ارتباط بدون خشونت', 'مارشال روزنبرگ', '#0891B2', 'روابط و ارتباط', ['ارتباط', 'همدلی', 'گفت‌وگو', 'حل تعارض'], 1999, true, false],
    [16, 'انسان خداگونه', 'یووال نوح هراری', '#7C3AED', 'تاریخ', ['آینده', 'فناوری', 'هوش مصنوعی', 'انسان'], 2015, true, false],
    [17, 'دنیای سوفی', 'یوستین گوردر', '#4F46E5', 'فلسفه', ['فلسفه', 'تاریخ فلسفه', 'رمان', 'پرسشگری'], 1991, false, true],
    [18, 'قورباغه را قورت بده', 'برایان تریسی', '#65A30D', 'خودسازی', ['بهره‌وری', 'اولویت‌بندی', 'مدیریت زمان', 'اهمال‌کاری'], 2001, false, false],
    [19, 'چرا ملت‌ها شکست می‌خورند', 'دارون عجم‌اوغلو و جیمز رابینسون', '#991B1B', 'تاریخ', ['اقتصاد', 'نهادها', 'قدرت', 'توسعه'], 2012, true, false],
    [20, 'از خوب به عالی', 'جیم کالینز', '#1D4ED8', 'کسب‌وکار', ['رهبری', 'مدیریت', 'سازمان', 'رشد'], 2001, true, true],
  ] as const).map(([id, title, author, accentColor, category, tags, publishYear, isEditorChoice, isClassic]): Book => ({
    id, title, author, cover: '', accentColor, category, tags: [...tags],
    readTime: '۱۰ دقیقه', rating: 0, publishYear,
    isFavorite: false, isRead: false, isPurchased: true, isDownloaded: false,
    isWantToRead: false, isTrending: false, isEditorChoice, isClassic, isNew: true,
    price: 0, progress: 0, summary: '', keyPoints: [], chapters: [],
  }))

];

const completedContent = [...contentPart1, ...contentPart2, ...contentPart3];
const contentById = new Map(completedContent.map((item) => [item.id, item]));

/** Bibliographic corrections use each work's original publication year. */
const bibliographic: Record<number, Partial<Book>> = {
  1: { originalTitle: 'Atomic Habits', publishYear: 2018 },
  2: { originalTitle: 'Thinking, Fast and Slow', publishYear: 2011 },
  3: { originalTitle: 'The Power of Now', publishYear: 1997 },
  4: { originalTitle: 'Principles: Life and Work', publishYear: 2017 },
  5: { originalTitle: "Man's Search for Meaning", publishYear: 1946 },
  6: { originalTitle: 'Deep Work', publishYear: 2016 },
  7: { title: 'انسان خردمند', originalTitle: 'Sapiens: A Brief History of Humankind', publishYear: 2011 },
  8: { originalTitle: 'The Compound Effect', publishYear: 2010 },
  9: { originalTitle: 'The 5 AM Club', publishYear: 2018 },
  10: {
    title: 'جسارت دوست‌نداشته‌شدن',
    author: 'ایچیرو کیشیمی و فومیتاکه کوگا',
    originalTitle: 'The Courage to Be Disliked',
    publishYear: 2013,
  },
  11: { originalTitle: 'The Art of Thinking Clearly', publishYear: 2011 },
  12: { originalTitle: 'The Psychology of Money', publishYear: 2020 },
  13: { originalTitle: 'Rich Dad Poor Dad', publishYear: 1997 },
  14: { originalTitle: 'How to Win Friends and Influence People', publishYear: 1936 },
  15: { originalTitle: 'Nonviolent Communication: A Language of Life', publishYear: 1999 },
  16: { originalTitle: 'Homo Deus: A Brief History of Tomorrow', publishYear: 2015 },
  17: { originalTitle: "Sophie's World", publishYear: 1991 },
  18: { originalTitle: 'Eat That Frog!', publishYear: 2001 },
  19: { originalTitle: 'Why Nations Fail', publishYear: 2012 },
  20: { originalTitle: 'Good to Great', publishYear: 2001 },
};

const toFaDigits = (value: number) => String(value).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

/**
 * The 20 catalog books with complete original Dibacheh summaries.
 * Book/chapter IDs stay stable so local progress, favorites, notes and
 * highlights keep mapping to the same books after the content upgrade.
 */
export const initialBooks: Book[] = catalogBase.map((base) => {
  const content = contentById.get(base.id);
  if (!content) return { ...base, cover: '', rating: 0, reviews: [] };
  const words =
    wordCount(content.summary) +
    wordCount(content.mainIdea) +
    wordCount(content.suitableFor) +
    content.keyPoints.reduce((sum, item) => sum + wordCount(item), 0) +
    content.practicalActions.reduce((sum, item) => sum + wordCount(item), 0) +
    content.chapters.reduce((sum, chapter) => sum + wordCount(chapter.title) + wordCount(chapter.content), 0);
  // ~160 Persian words/minute for comfortable summary reading.
  const minutes = Math.max(5, Math.round(words / 160));
  return {
    ...base,
    ...bibliographic[base.id],
    cover: '',
    rating: 0,
    reviews: [],
    isFavorite: false,
    isRead: false,
    isWantToRead: false,
    isDownloaded: false,
    progress: 0,
    readTime: `${toFaDigits(minutes)} دقیقه`,
    summary: content.summary,
    mainIdea: content.mainIdea,
    keyPoints: content.keyPoints,
    practicalActions: content.practicalActions,
    suitableFor: content.suitableFor,
    chapters: content.chapters,
  };
});

export const categoryDescriptions: Record<string, string> = {
  'خودسازی': 'عادت‌های کوچک و رشد روزمره',
  'روان‌شناسی': 'ذهن، تصمیم‌گیری و معنای زندگی',
  'معنویت': 'حضور، آرامش و رهایی از نشخوار ذهنی',
  'کسب‌وکار': 'کار بهتر، رهبری و تصمیم‌های مهم',
  'تاریخ': 'انسان، تمدن و داستان جامعه‌ها',
  'فلسفه': 'آزادی، رابطه و شناخت خود',
  'مالی': 'پول، تصمیم‌های مالی و ساختن آینده',
  'روابط و ارتباط': 'گفت‌وگوی بهتر، همدلی و رابطه سالم',
};
