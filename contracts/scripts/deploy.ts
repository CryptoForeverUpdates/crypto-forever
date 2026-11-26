import { ethers, network } from 'hardhat';

const OFFICIAL_MAINNET_AGENT_ID_REGISTRY =
  '0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F';

async function main() {
  const [deployer] = await ethers.getSigners();
  const chainId = network.config.chainId;

  console.log(`Deploying with account: ${deployer.address} on chainId ${chainId}`);

  if (chainId === 56 && process.env.CONFIRM_MAINNET_DEPLOY !== 'true') {
    throw new Error(
      'Mainnet deployment blocked by safety check. Set CONFIRM_MAINNET_DEPLOY=true only after explicit approval.',
    );
  }

  let registryAddress = '';

  if (chainId === 56) {
    registryAddress =
      process.env.AGENT_ID_REGISTRY_MAINNET?.trim() ||
      OFFICIAL_MAINNET_AGENT_ID_REGISTRY;
  } else if (chainId === 97) {
    const configured = process.env.AGENT_ID_REGISTRY_TESTNET?.trim();
    if (configured) {
      registryAddress = configured;
    } else {
      console.log(
        'No AGENT_ID_REGISTRY_TESTNET configured; deploying MockHandleRegistry for Testnet testing...',
      );
      const MockRegistry = await ethers.getContractFactory('MockHandleRegistry');
      const mockRegistry = await MockRegistry.deploy();
      await mockRegistry.waitForDeployment();
      registryAddress = await mockRegistry.getAddress();
      console.log(`MockHandleRegistry deployed at: ${registryAddress}`);
    }
  } else {
    const MockRegistry = await ethers.getContractFactory('MockHandleRegistry');
    const mockRegistry = await MockRegistry.deploy();
    await mockRegistry.waitForDeployment();
    registryAddress = await mockRegistry.getAddress();
    console.log(`Local MockHandleRegistry deployed at: ${registryAddress}`);
  }

  const Hub = await ethers.getContractFactory('CryptoForeverAgentHub');
  const hub = await Hub.deploy(registryAddress, deployer.address);
  await hub.waitForDeployment();

  const hubAddress = await hub.getAddress();
  console.log(`CryptoForeverAgentHub deployed at: ${hubAddress}`);
  console.log(`Bound Agent ID Registry: ${registryAddress}`);
  console.log(
    `Verify on BscScan: npx hardhat verify --network ${network.name} ${hubAddress} ${registryAddress} ${deployer.address}`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
