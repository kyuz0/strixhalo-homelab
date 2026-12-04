# Clustering with RDMA

RDMA stands for Remote Direct Memory Access. 

> [!TIP]
> The best place to discuss Strix Halo clustering is in the `#clustering` 
> channel of the Discord linked at this Wiki's homepage.

With RDMA and low latencies like 1-7µs, [tensor parallelism](https://huggingface.co/docs/text-generation-inference/conceptual/tensor_parallelism) (TP) can provide a speedup for inference. Clustering will also let run run bigger
models that don't fit in the memory of a single PC.

At the moment (late 2026), you have various options with your Strix Halos:

## Using USB4 ports

This is the cheapest and easiest solution.
Most Strix Halos have two USB4v1 (40GBit/s) ports. Some have a USB4v2 (80GBit/s) port.
You can use both USB4v1 ports to achieve higher bandwidth.
For inference, you can expect around 95% percent of the performance (prefill and token generation) 
of the options below.

> [!TIP]
> Strix Halo has had a BIOS issue which used to limit the transmit bandwidth to 
> around 22GBit/s. Luckily there is finally a fix now called [USB4-H2H](https://github.com/neuhaus/donnerkeule/blob/main/tools/usb4-h2h/README.md) which 
> unlocks around 32GBit/s per direction per USB4v1 cable.

> [!WARNING]
> Even with known good USB4 / Thunderbolt 3 cables, the Host-to-Host connection between the two Strix Halo PCs 
> is often established at Thunderbolt 2 speeds (i.e. 20GBit/s instead of 40GBit/s).
> Things that may help: Disconnecting both ends of the cable and waiting for 10 seconds, or plugging in a
> Slave device like an external SSD into the port and then switch back to the Host.

RDMA via USB4 requires using custom Linux kernel modules such as:

- [Donnerkeule](https://github.com/neuhaus/donnerkeule/), a fork of thunderbolt-ibverbs with support for 2 cables with Gufo
- [thunderbolt-ibverbs](https://github.com/hellas-ai/thunderbolt-ibverbs) which also supports networking with Apple
- [strix-dual-exp](https://github.com/doctomoe2019/strix-dual-exp) which supports USB4v2 specifically
- [strix-rdma](https://github.com/jyatesdotdev/strix-rdma)
- [Odinlink-Five](https://github.com/Geramy/OdinLink-Five) - not recommended, doesn't work reliably for me

With these kernel modules, you can achieve latency as low as 6.3µs. Use a recent Linux kernel like 7.3+ for best results.

You can also use [StrixFold](https://github.com/Shoestring-dev/StrixFold) to run DeepSeek V4.1 Flash at 2.9bpw using the standard thunderbolt-net kernel modules 
with good results after tweaking.

Once you have RDMA working you can use things like the [gufo RDMA fork](https://github.com/neuhaus/gufo) or [ds4-vllm](https://github.com/AlexKGwyn/ds4-vllm) for inference.

#### Three Strix Halos via USB4

In theory you can network three Strix Halo using the two USB4 ports.
Depending on  the topology of the LLM, this may not provide a good
benefit. Feel free to expand on this topic in this Wiki!

The options below will require a PCIe port. Some Strix Halos already have one 
(the Framework Desktop in particular), others have Oculink ports and all Strix Halos 
have M.2 ports that can be converted into Oculink and then PCIe 4.0 x4. You will also
need a small power supply for the NICs (*Network Interface Card*), some cooling (a fan) 
and a DAC (*Direct Attach Cable*). To network more than two PCs with NICs, you'll 
need a suitable switch.

## Using RoCE v2 (*RDMA over Converged Ethernet*). 
I believe the best resource for this solution is [Donato's video from February 2026](https://www.youtube.com/watch?v=nnB8a3OHS2E). He shows a setup using Intel E810 cards (they cost around 200€ each).

## Using Infiniband 

There is a cheap option with used PCIe 3.0 cards (e.g. ConnectX-3 for less than $30 each) that limit your bandwidth 
to around 3300MB/s. The latency is very good at 1µs. I've written a [HOWTO](Clustering_with_Infiniband.md) for this setup.

You can also get more recent Infiniband cards that support PCIe 4.0 x4 at a higher cost (probably not below 
200€ per card) and enjoy higher bandwidth inbetween your two machines. The latency will be the same.

