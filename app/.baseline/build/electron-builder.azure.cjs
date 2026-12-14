// Release config with Azure Trusted Signing. The normal `npm run installer` stays unsigned for local builds;
// this file is only used by `npm run installer:azure` and needs the Azure values in the environment:
//
//   AZURE_TENANT_ID, AZURE_CLIENT_ID, AZURE_CLIENT_SECRET   (service principal, read by electron-builder)
//   AZURE_PUBLISHER_NAME     e.g. "Gustaff UG (haftungsbeschränkt)"
//   AZURE_ENDPOINT           e.g. "https://weu.codesigning.azure.net/"
//   AZURE_SIGNING_ACCOUNT    the Trusted Signing account name
//   AZURE_CERT_PROFILE       the certificate profile name
//
// electron-builder writes the publisher into app-update.yml; electron-updater then rejects installers with another signer.
const base = require('../package.json').build

const need = (name) => {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is missing: use the Azure signing environment for this build`)
  return value
}

module.exports = {
  ...base,
  win: {
    ...base.win,
    publisherName: need('AZURE_PUBLISHER_NAME'),
    azureSignOptions: {
      publisherName: need('AZURE_PUBLISHER_NAME'),
      endpoint: need('AZURE_ENDPOINT'),
      codeSigningAccountName: need('AZURE_SIGNING_ACCOUNT'),
      certificateProfileName: need('AZURE_CERT_PROFILE'),
    },
  },
}
