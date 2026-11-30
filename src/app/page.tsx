import Link from "next/link";
import { Download, RefreshCw, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Converter } from "@/components/converter";
import { Downloader } from "@/components/downloader";
import { ThemeToggle } from "@/components/theme-toggle";

const PLATFORMS = ["YouTube", "X / Twitter", "Instagram", "TikTok", "Facebook", "Reddit", "Vimeo", "SoundCloud", "Twitch", "Dailymotion"];

const FEATURES = [
  { icon: Zap, title: "Hızlı", text: "Linki yapıştır, kaliteyi seç, saniyeler içinde indir." },
  { icon: ShieldCheck, title: "Gizli", text: "Kayıt yok. Dosyalar 30 dakika sonra sunucudan silinir." },
  { icon: Sparkles, title: "Her format", text: "Video, ses, görsel ve ofis belgeleri arasında dönüştür." },
];

const Home = () => (
  <div className="relative min-h-dvh overflow-x-hidden">
    <div aria-hidden className="bg-brand/15 pointer-events-none absolute -top-40 left-1/2 h-80 w-[48rem] max-w-[150vw] -translate-x-1/2 rounded-full blur-3xl" />

    <header className="relative mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
      <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
        <span className="bg-brand text-brand-foreground grid size-8 place-items-center rounded-lg">
          <Download className="size-4" />
        </span>
        Klipo
      </Link>
      <ThemeToggle />
    </header>

    <main className="relative mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6 sm:pt-14">
      <section className="mb-8 space-y-4 text-center">
        <Badge variant="outline" className="bg-background/60 backdrop-blur">
          Ücretsiz · Kayıt yok · Reklamsız
        </Badge>
        <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          Linki yapıştır, <span className="text-brand">gerisini bize bırak.</span>
        </h1>
        <p className="text-muted-foreground mx-auto max-w-xl text-pretty">
          1000+ siteden MP4 video ya da MP3 ses indir. Elindeki dosyayı da tek tıkla istediğin formata çevir.
        </p>
      </section>

      <Tabs defaultValue="download" className="gap-6">
        <TabsList className="mx-auto grid h-11 w-full max-w-sm grid-cols-2">
          <TabsTrigger value="download">
            <Download />
            İndir
          </TabsTrigger>
          <TabsTrigger value="convert">
            <RefreshCw />
            Dönüştür
          </TabsTrigger>
        </TabsList>

        <TabsContent value="download" className="space-y-6">
          <Downloader />
          <div className="flex flex-wrap justify-center gap-1.5">
            {PLATFORMS.map((platform) => (
              <Badge key={platform} variant="secondary" className="text-muted-foreground font-normal">
                {platform}
              </Badge>
            ))}
            <Badge variant="secondary" className="text-muted-foreground font-normal">
              +1000 site
            </Badge>
          </div>
        </TabsContent>

        <TabsContent value="convert">
          <Converter />
        </TabsContent>
      </Tabs>

      <section className="mt-16 grid gap-4 sm:grid-cols-3">
        {FEATURES.map(({ icon: Icon, title, text }) => (
          <div key={title} className="space-y-2">
            <Icon className="text-brand size-5" />
            <h2 className="font-medium">{title}</h2>
            <p className="text-muted-foreground text-sm">{text}</p>
          </div>
        ))}
      </section>
    </main>

    <footer className="text-muted-foreground relative border-t px-4 py-6 text-center text-xs">
      Yalnızca indirme hakkına sahip olduğun içerikleri indir. Telif hakkı ve platform kurallarına uymak kullanıcının sorumluluğundadır.
    </footer>
  </div>
);

export default Home;
