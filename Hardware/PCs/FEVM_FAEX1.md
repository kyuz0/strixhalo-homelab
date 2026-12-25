# FEVM FAEX1

![FEVM FAEX1](./FEVM_FAEX1/fevm_faex1.jpg)

[[OFFICIAL SITE](https://fevmpc.com)]

A ~1 liter mini PC from FEVM with the Ryzen AI Max+ 395 and 64GB or 128GB RAM.

### Hardware

- **APU:** Ryzen AI Max+ 395, Radeon 8060S (gfx1151)
- **RAM:** 128GB LPDDR5X at 8000 MT/s (Micron MT62F4G32D8DV-023 WT)
- **Storage:** 3× M.2 PCIe 4.0 x4 (one shares lanes with OCuLink)
- **I/O:** OCuLink, 2× USB4, 10GbE (Marvell AQC113) + 2.5GbE (Realtek, `r8169`), Wi-Fi 7 / BT (MediaTek MT7925)
- **Size / weight:** 220 × 133 × 35 mm, ~1.15 kg
- **Retail box:** 33 × 23 × 10 cm
- **PSU:** external 245W GaN brick (YL245W1225, 20V × 12.25A)
- **Cooling:** two blower fans, aluminum case with a vented top
- **EC:** ITE IT5571

### Firmware

[@maxm86545](https://github.com/maxm86545) contributed the four firmware archives below in [PR #17](https://github.com/kyuz0/strixhalo-homelab/pull/17) and shared the [original download links and SHA-256 checksums](https://github.com/kyuz0/strixhalo-homelab/pull/17#issuecomment-8032209217).

> [!IMPORTANT]
> Check that the BIOS and EC match your board before flashing. The bundled BIOS scripts skip the ROM ID check. FEVM’s 1.11K tutorial shows the EC update first. Once it finishes, shut down, disconnect and reconnect power, then update the BIOS. Never interrupt power during either update.

| BIOS | BIOS mirror | EC mirror |
| --- | --- | --- |
| 1.11K (2026-12-11) | [BIOS 1.11K](./FEVM_FAEX1/Firmware/FAEX1_395_64G_128G_1.11K.zip) | [EC 1.31](./FEVM_FAEX1/Firmware/FAEX1_FAEX2_EC1.31.zip) |
| 1.11 (2026-11-23) | [BIOS 1.11](./FEVM_FAEX1/Firmware/FEVM_AI_395_S102_V1.11_M0C0xFF_8000_1_02_EC_V0.1.31_20261123-Afu.zip) | [EC 1.31](./FEVM_FAEX1/Firmware/FAEX1_FAEX2_EC1.31.zip) |
| 1.06 (2026-07-20) | [BIOS 1.06 with EC 1.29](./FEVM_FAEX1/Firmware/FAEX1_1.06BIOS_1.29EC.zip) | Included in BIOS archive |

The BIOS 1.11K and EC 1.31 archives match the files in the [FEVM 1.11K package](https://fevmpc.com/#/package-list) byte for byte. The 1.06 bundle matches the linked Google Drive copy. The original 1.11 download was unavailable for comparison.

Older versions (1.02C and 1.03) are mirrored on [archive.org](https://archive.org/details/fevm-faex1-firmware-drivers).

#### Community-reported firmware changes

**Changes 1.11 → 1.11K** (a rebuild of 1.11: AMD firmware other than the memory configuration, EC 1.31 and ACPI are unchanged):

- Some memory profiles (SPD) for 32/48/64GB boards are back to the 1.06 ones; 1.11 had other SK hynix parts there. The 128GB profile is unchanged.
- AMD CBS: five options that defaulted to 0 in 1.11 now have proper defaults:
  - SVM Enable = Enabled;
  - USB1 3.1 Port 0 = Auto;
  - iGPU Configuration = UMA_SPECIFIED;
  - I3C/I2C 1 Enable = I2C Enabled;
  - System Configuration = 120W.
- Performance Set: the UMA Memory Settings options depend on the installed memory; still no 512M:
  - 64GB: Default, 1G, 2G, 4G, 8G, 16G, 32G and 48G;
  - 128GB: Default, 1G, 2G, 4G, 8G, 16G, 32G, 64G and 96G.
- BIOS setup: typing `oemshow` shows the AMD PBS page under Advanced, and `oemhide` hides it. AMD PMF Feature is now always visible.
- The iGPU BAR is capped at 64 GB when UMA is larger than 64 GB.

**Changes 1.06 → 1.11:**

- AMD base: StrixHaloPI 1.0.0.2b → GorgonHaloPI 1.0.0.0b. Microcode `0x0B700037` → `0x0B70003E`, SMU 100.7.0 → 100.14.0, PSP 0.40.0.65 → 0.40.0.6D, ABL 53.12.10.15 → 67.27.10.10, MPIO 0.10.4.76 → 0.10.7.A2, VBIOS 23.11.0.24 → 25.11.0.3.
- PSP rollback level (SPL) 2 → 3.
- Performance Set: new ERP Ready, default Enable, and AC_POWER_LOSS, greyed out while ERP Ready is enabled; UMA Memory Settings drops 512M and 24G and adds 48G/128G/144G/160G.
- AMD Overclocking: PBO Limits, GPU Boost Clock Override, Platform Thermal Throttle Ctrl and GFX Curve Optimizer were always hidden in 1.06 and now show up depending on the PBO mode.
- AMD CBS: DF, UMC, SMU Common Options, PSPP Policy, I3C/I2C, USB and Firmware Anti-rollback options are no longer hidden; new SMU Feature form with FAN CONTROLLER; UMA Frame buffer Size adds 80G/144G/160G/192G; new UMA Carveout Index Max.
- ACPI: the `_Q49` handler that passed EC power limits to ALIB is removed from the DSDT.
- EC 1.29 → 1.31: adds ERP Ready support and extends the power-on sequence from 20 to 24 steps. The ERP Ready value is stored in the EC; when it is enabled, the EC drives GPIO H5 low on shutdown. According to the BIOS help, Wake-on-LAN, RTC wake and power-on after AC loss need ERP Ready = Disable. Fan control, temperatures and power limits are unchanged. BIOS 1.06 has no ERP Ready option, so EC 1.31 on BIOS 1.06 stays with ERP enabled.
- Package: the BIOS and the EC come as separate archives; the BIOS archive has the full USB stick layout, `efi/Boot` + `0_Afu_Flash`.

**BIOS update without Windows** (from a UEFI Shell USB stick, tested 1.03 → 1.06):

- The 1.06 archive is missing the `efi/Boot` folder with the UEFI Shell, and its BIOS folder is not named the way the script expects. Build a FAT32 USB stick like this:
  ```
  efi/Boot/BootX64.efi     <- from the 1.03 archive (UEFI Shell)
  efi/Boot/startup.nsh     <- from the 1.03 archive
  0_Afu_Flash/             <- contents of FAEX1_1.06_BIOS from the 1.06 archive (Flash.cmd, *.bin, Tools/)
  ```
  `0_Afu_Flash` must contain exactly one `.bin`.
- Disable Secure Boot (the shell is unsigned), boot from the stick (F7), `startup.nsh` runs AFU with `/CAPSULE /P /B /N /K /L /X /RLC:E`; confirm with `y`, the machine reboots into the BIOS flash screen and reboots again.
