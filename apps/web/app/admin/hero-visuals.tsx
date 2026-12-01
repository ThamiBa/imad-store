"use client";
import { useState } from "react";
import type { SiteContent } from "@imad-store/shared";
import { uploadProductImage, type Product } from "@/lib/api";
import { ProductPhoto } from "@/components/store/ProductPhoto";
import { useAdminLocale } from "./admin-locale";

export function HeroVisuals({
  ids,
  products,
  visuals,
  busy,
  onChange,
  onBusyChange,
}: {
  ids: string[];
  products: Product[];
  visuals: NonNullable<SiteContent["heroProductVisuals"]>;
  busy: boolean;
  onChange: (id: string, image: string | null) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const { t, locale } = useAdminLocale();
  const [message, setMessage] = useState("");
  if (!ids.length) return null;
  return (
    <div className="hero-dedicated-visuals">
      <h4>{t("Photos du défilé couture")}</h4>
      <p className="admin-muted">
        {t(
          "Importez une photo PNG ou WebP à fond transparent pour chaque produit. La photo du catalogue reste intacte. Sans photo dédiée, le bandeau conserve la photo originale avec son fond.",
        )}
      </p>
      <div className="hero-visual-list">
        {ids.map((id) => {
          const product = products.find((p) => p.id === id);
          if (!product) return null;
          const name =
            locale === "ar" ? product.nameAr || product.nameFr : product.nameFr || product.nameAr;
          const image = visuals.find((v) => v.productId === id)?.image;
          return (
            <div key={id} className="hero-visual-editor">
              <div className="hero-visual-preview">
                <ProductPhoto
                  images={image ? [image, ...product.images] : product.images}
                  name={name}
                  sizes="90px"
                />
              </div>
              <div className="hero-visual-fields">
                <strong dir="auto">{name}</strong>
                <label>
                  {t("Photo dédiée au bandeau")}
                  <input
                    type="file"
                    accept="image/png,image/webp,image/jpeg"
                    aria-label={`${t("Photo dédiée au bandeau")} · ${name}`}
                    disabled={busy}
                    onChange={async (event) => {
                      const input = event.currentTarget,
                        file = input.files?.[0];
                      if (!file) return;
                      setMessage("");
                      onBusyChange(true);
                      try {
                        const uploaded = await uploadProductImage(file);
                        onChange(id, uploaded);
                        setMessage(
                          t("Photo ajoutée au brouillon. Vérifiez l’aperçu avant de publier."),
                        );
                      } catch {
                        setMessage(t("Image invalide : PNG, JPEG ou WebP, 5 Mo maximum."));
                      } finally {
                        input.value = "";
                        onBusyChange(false);
                      }
                    }}
                  />
                </label>
                {image ? (
                  <button
                    type="button"
                    className="admin-button"
                    disabled={busy}
                    onClick={() => onChange(id, null)}
                  >
                    {t("Revenir à la photo du catalogue")}
                  </button>
                ) : (
                  <small>{t("Photo du catalogue utilisée")}</small>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
