const [major,minor]=process.versions.node.split('.').map(Number);
if(major<24||(major===24&&minor<12)){
 console.error('Use Node.js 24.12 or newer. In Cloud Shell run: nvm install 24 && nvm use 24');
 process.exit(1);
}
