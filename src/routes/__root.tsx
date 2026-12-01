import { HeadContent, Scripts, createRootRoute } from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { TanStackDevtools } from "@tanstack/react-devtools";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { UserProvider } from "@/components/auth-provider";
import { Toaster } from "@/components/ui/sonner";
import appCss from "../styles.css?url";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 },
  },
});

// Browsers cache favicons outside the normal HTTP cache; bump this when the icon
// set changes so returning visitors actually pick the new one up.
const ICON_VER = 2;

export const Route = createRootRoute({
  head: () => ({
    meta: [
      {
        charSet: "utf-8",
      },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1",
      },
      {
        title: "SE Expenses",
      },
      {
        name: "description",
        content:
          "Project-centric expense and income tracking for solo entrepreneurs and indie developers.",
      },
      {
        property: "og:type",
        content: "website",
      },
      {
        property: "og:title",
        content: "SE Expenses",
      },
      {
        property: "og:description",
        content: "Know whether each project earns its keep.",
      },
      {
        property: "og:image",
        content: "/og-image.png",
      },
      {
        name: "theme-color",
        content: "#4f46e5",
      },
    ],
    links: [
      {
        rel: "icon",
        href: `/favicon.ico?v=${ICON_VER}`,
        sizes: "16x16 32x32 48x48",
      },
      {
        rel: "icon",
        type: "image/png",
        href: `/logo192.png?v=${ICON_VER}`,
        sizes: "192x192",
      },
      {
        rel: "apple-touch-icon",
        href: `/apple-touch-icon.png?v=${ICON_VER}`,
      },
      {
        rel: "manifest",
        href: "/manifest.json",
      },
      {
        rel: "stylesheet",
        href: appCss,
      },
    ],
  }),
  notFoundComponent: () => (
    <main className="container mx-auto p-4 pt-16">
      <h1 className="text-lg font-medium">404</h1>
      <p>The requested page could not be found.</p>
    </main>
  ),
  shellComponent: RootDocument,
});

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <QueryClientProvider client={queryClient}>
          <UserProvider>{children}</UserProvider>
          <Toaster position="bottom-right" richColors closeButton />
        </QueryClientProvider>
        {import.meta.env.DEV && (
          <TanStackDevtools
            config={{
              position: "bottom-right",
            }}
            plugins={[
              {
                name: "Tanstack Router",
                render: <TanStackRouterDevtoolsPanel />,
              },
            ]}
          />
        )}
        <Scripts />
      </body>
    </html>
  );
}
