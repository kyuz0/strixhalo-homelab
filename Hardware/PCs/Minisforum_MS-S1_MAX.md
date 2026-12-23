# Minisforum MS-S1 MAX

![Minisforum MS-S1 MAX](./Minisforum_MS-S1_MAX/minisforum-ms-s1-max.jpg)

[[OFFICIAL PRODUCT PAGE](https://store.minisforum.com/products/minisforum-ms-s1-max-mini-pc)]

Something interesting with unique(?) board, cooling, 2x10G ethernet and integrated PSU.

### User Manual
- [User Manual zip](https://pc-file.s3.us-west-1.amazonaws.com/MS-S1+MAX/user+manual/%E7%94%B5%E5%AD%90%E6%A1%A3%E8%AF%B4%E6%98%8E%E4%B9%A6+SHWSA+(10%E4%B8%AA%E8%AF%AD%E8%A8%80+V1)+2025.10.23.zip)

Availability: September 2025.

> [!NOTE]
> The included 10G NICs are unstable on Linux with older kernels. More info:  
> - https://www.reddit.com/r/MINISFORUM/comments/1ovcph0/mss1_max_arrived_both_realtek_nics_missing_from/
> - https://bugzilla.kernel.org/show_bug.cgi?id=220770
> 
> Make sure that you're running kernel 6.17.11 or 6.18+ to avoid problems.

### Fan control (Linux)

The stock fan curve is conservative (~40% duty only at 93 °C), so under sustained CPU/GPU load (e.g. local LLM inference) the APU reaches Tjmax and throttles. The MS-S1 MAX exposes no standard Linux fan control (no hwmon PWM, no tachometer, no ACPI fan object), and on Fedora `ec_sys` is unavailable while Secure Boot lockdown blocks debugfs.

Open-source tool for this board: **[ms-s1-max-fans-control](https://github.com/raimondomartire/ms-s1-max-fans-control)** — a small signed kernel module exposes the EC as `/dev/strixec` (works under Secure Boot + SELinux), with CLI/GUI fan-curve profiles and systemd persistence.

Reverse-engineered EC map: CPU temperature at `0x09`; fan-curve tables at `0x11` (fan 1) and `0x31` (fan 2), 7 × 3-byte records `[temp, hysteresis, duty%]` read live by the firmware. Note: this board is **not** a Sixunited AXB35-02 (different EC layout). Full details in the repo's `docs/EC-MAP.md`.

### USB4 / Thunderbolt 5 Ports (Rear vs. Front)

The MS-S1 MAX exposes **three** separate USB4 / Thunderbolt NHI controllers (verified on BIOS `1.11`, Ubuntu 26.04.1 LTS, Linux `7.3.0-23-generic`):

| Ports | Controller | Direct Host-to-Host Link | Notes |
| :--- | :--- | :--- | :--- |
| **Rear 2 × USB4 v2 (80G)** | Intel `JHL9580` Barlow Ridge (`domain0`, `usb4_port1` & `usb4_port3`) | **`80 Gb/s` symmetric per cable** (`40.0 Gb/s × 2`, **`160 Gb/s`** combined with 2 TB5 cables) | Best ports for dual-node `thunderbolt_stream` (`/dev/tbstream0..3`). Aggregate payload is bounded by JHL9580's PCIe 4.0 ×4 uplink (~64 Gb/s raw; measured **`9.96 GB/s` full-duplex aggregate** across 4 streams). |
| **Front 2 × USB4 (40G)** | Dual AMD SoC native USB4 (`domain1`, `domain2`) | `20 Gb/s` per cable (`10.0 Gb/s × 2`) out of the box | Works cleanly with `thunderbolt_stream` as a fallback, but negotiates Gen2×2 without a BIOS/SMU H2H override. |

### Linux & Clustering Tuning Notes (Ubuntu 26.04)

- **Mainline `thunderbolt_stream` without a custom kernel:** Official Ubuntu 26.04 `resolute-updates` ships `linux-image-7.3.0-23-generic` with `CONFIG_USB4_STREAM=m` (`thunderbolt_stream.ko.zst`) and `CONFIG_USB4_CONFIGFS=m` built in.
- **BIOS UMA & TTM:** Keep BIOS UMA VRAM carveout at **1 GiB** (default on BIOS `1.11`) and manage unified GPU memory dynamically via GRUB (`iommu=pt ttm.pages_limit=29360128 ttm.page_pool_size=29360128 kho=off thunderbolt.clx=0` for 112 GiB GTT on 128 GiB units). Keep `iommu=pt` rather than `amd_iommu=off` when using USB4 DMA.
- **Default Ubuntu LVM root cap:** Ubuntu Server's installer caps `/` at 100 GB on the 2 TB NVMe; run `sudo lvextend -l +100%FREE -r /dev/ubuntu-vg/ubuntu-lv` before downloading large checkpoints.
- **USB4 NHI Runtime PM:** All three NHI controllers default to `power/control=auto`, which can trigger mid-run RX CRC errors under heavy USB4 load. Pin them on via udev:
  ```udev
  ACTION=="add|bind", SUBSYSTEM=="pci", DRIVER=="thunderbolt", ATTR{power/control}="on"
  ```
- **Barlow Ridge `thunderbolt_stream` IRQ tuning:** Under default Linux 7.3 stream settings (`busy_poll=0`, `throttling=8192`), the rear Intel Barlow Ridge controller fires **~60,000 MSI-X interrupts/second** during dual-node `vllm-strix` serving, perturbing ROCm/HIP submission threads. Setting `busy_poll=1` and `throttling=0` on each `/sys/kernel/config/thunderbolt/stream/<svc>/data{0,1}` channel (plus pinning `VLLM_STRIX_USB4_PROGRESS_CPU=15`) drops serving IRQs to **0** (`12.0 µs` 8 KiB / `21.2 µs` 48 KiB in-graph all-reduce, cutting ~25 ms/step end-to-end on `GLM-5.3-Flash-NVFP4`).
- **Clean dual-node teardown:** When stopping a dual-USB4 `vllm-strix` pair on Barlow Ridge, stop Rank 0 (Head) first and let Rank 1 exit via the USB4 goodbye handshake; stopping both simultaneously can trigger kernel `hop deactivation failed` warnings until `thunderbolt_stream` configfs entries are torn down and the module is reloaded.
- **Dual-CCD CPU sidecar pinning:** The Ryzen AI Max+ 395 has two 8-core Zen 5 CCDs (`0–7` and `8–15`, 32 MB L3 each). Pinning CPU-only inference sidecars (such as `llama.cpp` `Qwen3-Embedding-0.6B`) strictly within a **single CCD** (`cpuset: "0-7"` or `"8-13"`) avoids cross-CCD L3 barrier jitter — switching from cross-CCD `4-13` to single-CCD `0-7` cut short-query p95 latency **23×** (`645.4 ms` → `27.6 ms`, median `27.1 ms`) while keeping core `15` isolated for USB4 progress polling.
