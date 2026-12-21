const fs=require('node:fs'),path=require('node:path');
fs.copyFileSync(path.resolve(__dirname,'../../tiempo.js'),path.join(__dirname,'tiempo.js'));
