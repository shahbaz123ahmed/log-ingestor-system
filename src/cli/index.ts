// CLI query tool
import { Pool } from 'pg';
import * as readline from 'readline';

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

const dbPool = new Pool({ connectionString: process.env.DATABASE_URL });

async function interactiveSearch() {
    console.log('\n🔍 Log Query CLI (type "exit" to quit)\n');
    
    const ask = () => {
        rl.question('> ', async (input) => {
            if (input === 'exit') {
                await dbPool.end();
                process.exit(0);
            }
            
            // Parse "level:error message:fail search:database"
            const filters: any = {};
            const parts = input.match(/(\w+):"([^"]+)"|(\w+):(\S+)/g);
            parts?.forEach(part => {
                const [, key, quotedVal, key2, val] = part.match(/(\w+):"([^"]+)"|(\w+):(\S+)/) || [];
                filters[key || key2] = (quotedVal || val);
            });
            
            const res = await fetch(`http://localhost:3000/query?${new URLSearchParams(filters)}`);
            const data = await res.json();
            
            console.table(data.logs);
            console.log(`\n📊 Total: ${data.total} logs\n`);
            ask();
        });
    };
    
    ask();
}

interactiveSearch();