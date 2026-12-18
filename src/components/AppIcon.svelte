<script lang="ts">
  import { appColor, appIconUrl, appInitial } from "../lib/apps";

  interface Props {
    app: string;
    size?: number;
  }

  let { app, size = 24 }: Props = $props();
  const icon = $derived(appIconUrl(app));
  const glyphSize = $derived(Math.max(10, Math.round(size * 0.36)));
  const imgSize = $derived(Math.round(size * 1.16));
</script>

<span class="app-icon" style:width={`${size}px`} style:height={`${size}px`} aria-hidden="true">
  {#if icon}
    <img
      class="real"
      src={icon}
      alt=""
      draggable="false"
      style:width={`${imgSize}px`}
      style:height={`${imgSize}px`}
    />
  {:else}
    <span class="fallback" style:--glyph-color={appColor(app)} style:font-size={`${glyphSize}px`}>
      {appInitial(app)}
    </span>
  {/if}
</span>

<style>
  .app-icon {
    position: relative;
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .real {
    display: block;
    object-fit: contain;
    pointer-events: none;
  }

  .fallback {
    width: 82%;
    height: 82%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 24%;
    background: color-mix(in srgb, var(--glyph-color) 16%, var(--ns-surface));
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--glyph-color) 30%, transparent);
    color: var(--glyph-color);
    font-family: var(--ns-font-sans);
    font-weight: 650;
    letter-spacing: -0.4px;
    line-height: 1;
  }
</style>
