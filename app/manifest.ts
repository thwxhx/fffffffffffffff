import type { MetadataRoute } from "next";

/** Lets students "Add to Home Screen" on their phones; opens like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "NotCooked",
    short_name: "NotCooked",
    description: "Assignments, deadlines and notes for your class, in one place.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#009b72",
    icons: [
      { src: "/icon.png", sizes: "512x512", type: "image/png" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
