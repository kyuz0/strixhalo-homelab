# Clustering

The up to 128GB of memory provided by Strix Halo systems are a lot of memory, but sometimes you want more 😈. Luckily with **Llama.cpp** there is an option to utilize multiple systems and take advantage of their memory to run inference with even larger models.

## Networking

All Strix Halo systems have two USB4 v1 ports (40GBit/s) that are also Thunderbolt 3 compatible.
If you connect Strix Halo systems using a Thunderbolt 3 cable, you should see a thunderbolt-net connection in NetworkManager rightaway. This will provide around 9 GBit/s of bandwidth.

There doesn't seem to be routing with thunderbolt-net, so with two USB4 ports you can directly connect three Strix Halo systems for now. You can of course try to use other means to cluster more systems, like the Ethernet ports or connecting Infiniband Adapters via M.2 slots.

### Cabling

You need cables that can handle 40 GBit/s. The cheapest cables that are known to work are "_UGOURD Thunderbolt 40gbps_" that you can usually get for less than $5 each at 0.3m length from AliExpress. Good luck!

Note that the popular Sixunited AXB35 board has one USB4 port on the front and one on the back.

### Bonding

Bonding is using multiple network interfaces to get higher throughput, kind of like RAID for harddisks. There is a pending [kernel patch](https://lore.kernel.org/netdev/20251215121109.4042218-1-mika.westerberg@linux.intel.com/T/#t) that will allow bonding with thunderbolt-net. Until then it won't work.

## Llama.cpp with RPC

The Llama.cpp RPC architecture is [explained in the documentation](https://github.com/ggml-org/llama.cpp/blob/master/tools/rpc/README.md). The version of Llama.cpp provided by [kyuz0s toolboxes](https://github.com/kyuz0/amd-strix-halo-toolboxes) are compiled with this option _enabled_. 

Run `rpc-server` (part of llama.cpp) on all but one PC. It will make available your iGPU to the master PC. Use the `-c` option to make it cache the LLM data on the local disk (in the directory `~/.cache/llama.cpp/rpc/`). This will speed things up considerably on subsequent invocations of the same LLM.

On the **master** PC, you start `llama-server` with the `--rpc` option and provide it with the addresses of the other PCs. If you use Thunderbolt networking, make sure to give the addresses of the Thunderbolt interfaces.

### For example

1. Master PC with thunderbolt0 interface and IPv4 address 192.168.230.1

2. Second PC with thunderbolt0 interface and IPv4 address 192.168.230.2

This second PC is running "`rpc-server -c`"

On the master PC start `llama-server` as usual, but add the parameter `--rpc 192.168.230.2:50052`. If you have three PCs, add the third PC with a comma as separator: `--rpc 192.168.230.2:50052,192.168.230.3:50052`. 
Voilà! 

## vLLM

vLLM can span multiple Strix Halo nodes in two main ways: standard multi-node Ray / RCCL (over Ethernet/RDMA), or native **dual-USB4 Tensor Parallelism (`TP=2`)** via [`charlie12345/vLLM-AMD`](https://github.com/charlie12345/vLLM-AMD) (`vllm-strix`) over mainline Linux `thunderbolt_stream`.

### Dual-USB4 `TP=2` with `vllm-strix` (`thunderbolt_stream`)

Unlike `llama.cpp` RPC (layer-split pipeline parallelism, where single-user decode remains capped at `1×` node memory bandwidth), `TP=2` executes every layer across both APUs in lockstep — doubling effective memory bandwidth (~469 GB/s across two 128 GiB LPDDR5X-8000 nodes) and ~2× prefill compute.

- **Kernel prerequisite (no custom kernel on Ubuntu 26.04):** Requires Linux 7.2+ with `CONFIG_USB4_STREAM=m` and `CONFIG_USB4_CONFIGFS=m`. On Ubuntu 26.04 LTS, install official `linux-image-7.3.0-23-generic` (plus `linux-modules-*` / `linux-headers-*`) from `resolute-updates`.
- **Recommended kernel boot params (128 GiB nodes):**
  ```text
  iommu=pt ttm.pages_limit=29360128 ttm.page_pool_size=29360128 kho=off thunderbolt.clx=0
  ```
  `kho=off` prevents Linux 7.2+ CMA/KHO scratch reservations from eating into unified memory (`CmaFree: 0 kB`), and `iommu=pt` preserves safe USB4 DMA mapping. Also disable USB4 NHI PCI runtime PM (`power/control=on` via udev).
- **Mainline Linux 7.3 configfs setup:** On Linux 7.3, `/sys/kernel/config/thunderbolt/stream/` starts empty even after `modprobe thunderbolt_stream`. Discover bound peer services under `/sys/bus/thunderbolt/drivers/thunderbolt_stream/*.*`, `mkdir -p /sys/kernel/config/thunderbolt/stream/<svc>/data{0,1}`, write `-1` to `in_hopid` and `out_hopid` (allocating dynamic HopIDs `8` and `9` to expose `/dev/tbstream0..3`), and set `busy_poll=1` and `throttling=0` on each channel.
- **Control plane:** Connect a direct Ethernet link (e.g., 10GbE `10.10.10.1/30` ↔ `10.10.10.2/30`, MTU 9000) for Gloo rendezvous (`29500/tcp`) and metadata sync (`29501/tcp`).
- **Important tuning & operational tips:**
  - **Barlow Ridge IRQ elimination:** Setting `busy_poll=1`, `throttling=0`, and `VLLM_STRIX_USB4_PROGRESS_CPU=15` eliminated ~60,000 MSI-X IRQs/s on dual Intel `JHL9580` 80G ports (`5.4M+` → `0` IRQs during serving), cutting in-graph 8 KiB / 48 KiB all-reduce to **`12.0 µs` / `21.2 µs`**, reaching **`9.96 GB/s`** full-duplex, and improving live `GLM-5.3-Flash-NVFP4` decode by **+25.7%** (`174.0` → `143.0 ms/step`).
  - **128 GiB checkpoint loading:** For models with large shards (`RedHatAI/GLM-5.3-Flash-NVFP4`, 11 × ~18.6 GiB shards), pass `--safetensors-load-strategy lazy` and `VLLM_STRIX_MEM_GUARD_MIN_GIB=3.0` to avoid tripping the default 8 GiB memory guard during loading. `KV_CACHE_GB=12` fits cleanly (`829,808` KV tokens @ `256K` ctx, `~7–9.6 GiB` free/node).
  - **Head-first clean shutdown:** Stop Rank 0 (Head) first and let Rank 1 exit via USB4 goodbye before removing containers to avoid Barlow Ridge `hop deactivation failed` errors.
  - **Downloading onto an active serving node:** Set `HF_HUB_DISABLE_XET=1` (default `hf_xet` can spike to ~3.85 GiB RSS and trip `strix-mem-guard`; with XET disabled, RSS stays at ~184 MB at >100 MB/s).

#### Verified Reference (`2 × 128 GiB` Minisforum MS-S1 MAX, `RedHatAI/GLM-5.3-Flash-NVFP4`, `TP=2` + MTP `k=5`)

| Metric (Greedy `T=0`, `256K` ctx, `KV_CACHE_GB=12`) | Baseline (`busy_poll=0, thr=8192`) | Tuned (`DPM=high, busy_poll=1, thr=0, CPU=15`) |
| :--- | :---: | :---: |
| **Pure Code Decode** (Python B+ Tree, 183 steps, `4.20 tok/step`) | `23.33 tok/s` (`174.0 ms/step`) | **`29.32 tok/s` (`143.0 ms/step`)** |
| **Math / Combinatorics Decode** (211 steps, `3.64 tok/step`) | `21.1 tok/s` (`172.0 ms/step`) | **`25.48 tok/s` (`142.6 ms/step`)** |
| **Fresh 9.5K Needle Prefill** (0% prefix hit, 100% exact HIT) | `499–509 tok/s` | **`536.8 tok/s`** (`29.91 tok/s` post-9K decode) |
| **Barlow Ridge MSI-X IRQs (full suite)** | `5,400,000+` | **`0`** |

## Community

For further discussion join the [#beyond128g](https://discord.com/channels/1384139280020148365/1455307501472976979) discord channel.
