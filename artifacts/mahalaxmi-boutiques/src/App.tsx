import {
  Switch,
  Route as WouterRoute,
  Router as WouterRouter,
  useLocation,
} from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import HomePage from "@/pages/home";
import DesignsPage from "@/pages/designs";
import UploadPage from "@/pages/upload";
import ContactPage from "@/pages/contact";
import AdminPage from "@/pages/admin";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { ScrollToTop } from "@/components/scroll-to-top";
import { RouteScrollReset } from "@/components/route-scroll-reset";

const queryClient = new QueryClient();

function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col min-h-screen">
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
      <ScrollToTop />
    </div>
  );
}

function Router() {
  const [location] = useLocation();
  // The admin tool runs in its own minimal chrome — no public navbar/footer.
  if (location.startsWith("/admin")) {
    return <AdminPage />;
  }

  return (
    <Layout>
      <Switch>
        <WouterRoute path="/" component={HomePage} />
        <WouterRoute path="/designs" component={DesignsPage} />
        <WouterRoute path="/upload-design" component={UploadPage} />
        <WouterRoute path="/contact" component={ContactPage} />
        <WouterRoute component={NotFound} />
      </Switch>
    </Layout>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <RouteScrollReset />
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
