import { runCodePatchingPipeline } from './engine';

const requirements = "Crear una función segura que busque un usuario en la base de datos por su ID y retorne sus datos. El ID debe estar tipado y la función debe manejar errores de forma segura.";

const dangerousCode = `
function getUser(id) {
    // Código sin tipar, expuesto y sin try-catch
    const query = "SELECT * FROM users WHERE id = " + id;
    const result = db.execute(query);
    return result;
}
`;

async function main() {
  const cleanCode = await runCodePatchingPipeline(dangerousCode, requirements);
  console.log("================ RESULTADO FINAL ================");
  console.log(cleanCode);
}

main();
