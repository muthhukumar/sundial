<script lang="ts">
  interface Props {
    size?: number;
  }
  let { size = 24 }: Props = $props();
</script>

<svg
  class="mark"
  xmlns="http://www.w3.org/2000/svg"
  width={size}
  height={size}
  viewBox="0 0 32 32"
  fill="none"
  aria-hidden="true"
>
  <circle cx="16" cy="16" r="11.25" stroke="currentColor" stroke-opacity="0.28" stroke-width="1.2" />
  <path d="M16 1.7v2.1M30.3 16h-2.1M16 30.3v-2.1M1.7 16h2.1" stroke="currentColor" stroke-opacity="0.55" stroke-width="1.2" stroke-linecap="round" />
  <path d="M16 4.75A11.25 11.25 0 0 1 27.25 16" stroke="var(--ns-accent)" stroke-width="2.7" stroke-linecap="round" />
  <path d="M16 16 21.7 10.3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
  <circle cx="16" cy="16" r="2.35" fill="currentColor" />
  <circle cx="21.7" cy="10.3" r="1.45" fill="var(--ns-accent)" />
</svg>

<style>
  .mark {
    display: block;
    flex: none;
    color: var(--ns-text);
  }
</style>
