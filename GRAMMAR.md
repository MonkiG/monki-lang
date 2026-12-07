# Gramática de Monki — archivos `.mon`

Estado: **borrador de la fase 1**, pendiente de revisión.
Este documento cubre solo los archivos `nombre.mon` (lógica). `Nombre.c.mon` (componentes) queda reservado y no se define aquí.

Principios de diseño: pocos tokens, tipado estricto inferido (tipos explícitos solo en campos y parámetros), errores pensados para agentes y salida JS vanilla legible (ES modules, clases, sin runtime).
Las decisiones que no estaban en la spec original llevan la marca **[DECIDIDO]**; en cada caso se eligió la variante con menos tokens que sigue siendo estricta y sin ambigüedad.

Ejemplos de referencia: `examples/*.mon`, con su salida esperada en `examples/*.expected.js`.

## 1. Gramática (EBNF)

### 1.1 Léxico
```ebnf
Ident     = ( Letter | "_" ) { Letter | Digit | "_" } ;   (* que no sea keyword *)
TypeName  = Ident cuya primera letra es mayúscula ;      (* contextual, no es un token aparte *)
Number    = Digit { Digit | "_" } [ "." Digit { Digit | "_" } ] ;
String    = '"' { Char | Escape | Interp } '"' ;
Escape    = "\" ( "n" | "t" | "r" | '"' | "\" | "{" | "u{" Hex+ "}" ) ;
Interp    = "{" Expr "}" ;                                (* [DECIDIDO] "Hi {name}" → `Hi ${name}` *)
LineCmt   = "//" { cualquier carácter } ;                 (* hasta fin de línea *)
BlockCmt  = "/*" { cualquier carácter | BlockCmt } "*/" ; (* [DECIDIDO] multilínea, anidable *)
DocCmt    = "///" { cualquier carácter } ;                (* [DECIDIDO] documenta el item siguiente *)
Keywords  = "self" "enum" "if" "else" "match" "for" "in" "break" "continue"
            "true" "false" "null" ;
Punct     = "|" "||" "," ":" ";" "." "?." "?" "??" "->" "(" ")" "[" "]" "{" "}"
            "+" "-" "*" "/" "%" "==" "!=" "<" "<=" ">" ">=" "&&" "!"
            "=" "+=" "-=" "*=" "/=" ;
NL        = salto de línea significativo (ver 1.3) ;
```
No hay operadores de bits, así que `|` solo delimita parámetros de closure.
Un `///` se adjunta al Field, Decl, enum, variante o struct de la línea siguiente. Un doc comment huérfano da el aviso W0002. `//` y `/* */` se descartan.
Cada token guarda `space_before: bool`, que se usa para la regla de adyacencia (A3).

### 1.2 Sintaxis
```ebnf
File        = { NL } { [Doc] Field Term } { [Doc] Item Term } EOF ;
Term        = NL { NL } | EOF ;
Doc         = DocCmt NL { DocCmt NL } ;

Field       = Ident Type ;                      (* solo en la sección inicial, ver A4 *)
Item        = EnumDecl | StructDecl | Decl ;
Decl        = Ident Expr ;                      (* top-level: siempre declaración *)

EnumDecl    = "enum" TypeName "{" Seq<[Doc] Variant> "}" ;
Variant     = TypeName [ "(" Field { "," Field } [ "," ] ")" ] ;
StructDecl  = TypeName "{" Seq<[Doc] Field> "}" ;  (* [DECIDIDO] sin keyword; ver A11 *)
Seq<X>      = { NL } [ X { ( "," | NL ) { NL } X } [ "," ] ] { NL } ;

Type        = BaseType [ "?" ] ;
BaseType    = TypeName | "[" Type "]" ;

(* ---- Expresiones: precedencia de menor a mayor ---- *)
Expr        = Closure | Assign ;
Closure     = ( "|" [ Param { "," Param } ] "|" | "||" ) Expr ;   (* el cuerpo se extiende al máximo *)
Param       = "self" | Ident [ Type ] ;         (* [DECIDIDO] estilo Go: `|a, b Num|` → a y b son Num; ver A18 *)
Assign      = Coalesce [ AssignOp Expr ] ;      (* lado izquierdo = Place; resultado: Void; no se encadena *)
AssignOp    = "=" | "+=" | "-=" | "*=" | "/=" ;
Coalesce    = Or { "??" Or } ;                  (* [DECIDIDO] A13 *)
Or          = And { "||" And } ;
And         = Eq { "&&" Eq } ;
Eq          = Cmp [ ( "==" | "!=" ) Cmp ] ;     (* no asociativo *)
Cmp         = Add [ ( "<" | "<=" | ">" | ">=" ) Add ] ;   (* no asociativo *)
Add         = Mul { ( "+" | "-" ) Mul } ;
Mul         = Unary { ( "*" | "/" | "%" ) Unary } ;
Unary       = ( "-" | "!" ) Unary | Postfix ;
Postfix     = Primary { Call | Index | Member | OptMember } ;
Call        = ADJ "(" [ Expr { "," Expr } [ "," ] ] ")" ;   (* ADJ = sin espacio antes, ver A3 *)
Index       = ADJ "[" Expr "]" ;
Member      = "." Ident ;
OptMember   = "?." Ident ;                      (* [DECIDIDO] A13 *)
Primary     = Number | String | "true" | "false" | "null" | "self" | Ident
            | StructLit | ListLit | "(" Expr ")" | Block | If | Match | For | Closure ;
ListLit     = "[" [ Expr { "," Expr } [ "," ] ] "]" ;
StructLit   = TypeName "{" Seq<FieldInit> "}" ;  (* prohibido en cabeceras de if/match/for, ver A5 *)
FieldInit   = Ident [ ":" Expr ] ;               (* [DECIDIDO] shorthand: `Cart { items }` rellena `Items` con el local `items` *)
Place       = Ident | Postfix "." Ident | Postfix Index ;

(* ---- Bloques y control ---- *)
Block       = "{" { Sep } [ Stmt { Sep { Sep } Stmt } ] { Sep } "}" ;
Sep         = NL | ";" ;
Stmt        = LocalDecl | "break" | "continue" | Expr ;   (* se distinguen según A1 *)
LocalDecl   = Ident Expr ;
If          = "if" ExprNoStruct Block [ "else" ( If | Block ) ] ;
Match       = "match" ExprNoStruct "{" Seq<Arm> "}" ;
Arm         = Pattern "->" Expr ;
(* [DECIDIDO] un solo `for` estilo Go, sin `range` ni `while`/`loop` *)
For         = "for" [ ForHead ] Block ;          (* `for { }` = bucle infinito *)
ForHead     = Ident [ "," Ident ] "in" ExprNoStruct   (* `for x in xs`, `for i, x in xs`, `for i in 10` *)
            | ExprNoStruct ;                          (* `for cond { }` = while *)
Pattern     = "_" | [ "-" ] Number | String | "true" | "false" | "null"
            | Ident                              (* minúscula: binding *)
            | [ TypeName "." ] TypeName [ "(" Pattern { "," Pattern } ")" ] ;  (* variante de enum, A12 *)
ExprNoStruct = Expr sin StructLit en el nivel superior ;  (* entre paréntesis sí se admite; A5 *)
```

### 1.3 Reglas de newline
1. Dentro del `(` o `[` más interno, los NL se ignoran. Dentro de `{` son separadores, y un `{` abierto dentro de paréntesis vuelve a hacerlos significativos.
2. Un NL se ignora si va después de un token que no puede cerrar una expresión: un operador binario, `=` o un op-asignación, `,`, `.`, `?.`, `->`, `(`, `[`, `{`, o el `|` que cierra los parámetros de un closure.
3. Una línea que empieza con `.` o `?.` continúa la anterior (cadenas de métodos).
4. Un NL antes de `else` se ignora.
5. Una línea que empieza con un operador binario que no puede ser prefijo (`* / % == && || ?? ...`) da **E0103**, con help "move the operator to the end of the previous line".

---

## 2. Ambigüedades y su resolución

### Resueltas sin sintaxis nueva
| # | Caso | Resolución |
|---|---|---|
| **A1** | En un bloque, ¿`sub - x` es una expresión o declara `sub` con valor `-x`? | Regla general: Cuando una línea empieza con `Ident`, se mira el siguiente token: **operador binario** (incluidos `-` y `||`), **`=` u op-asignación**, **postfix adyacente** (`.`, `?.`, `(` o `[` sin espacio), **NL**, **`;`** o **`}`** → es expresión. **Cualquier otro inicio de expresión** (literal, ident, `(`/`[` con espacio, `|`, `!`, `if`, `match`, `{`, TypeName) → es declaración. Para declarar un valor negativo se escribe `x (-1)` o `x 0 - 1`. |
| **A2** | `\|\|` como closure vacío o como OR lógico | En posición prefija (nud) es un closure sin parámetros; en posición infija es OR. En top-level, `New \|\| Cart{…}` es siempre una declaración. En un bloque, `f \|\| x` es un OR según A1; un closure local sin parámetros se escribe `f (\|\| x)`. |
| **A3** | `foo (x)`: ¿llamada o declaración de `foo` con valor `(x)`? | Las llamadas `(` y los índices `[` deben ir **pegados** al callee. `foo(x)` es una llamada; `foo (x)` es una declaración. Si queda un `(` suelto en medio de una expresión → E0104 "remove the space: `foo(x)`". |
| **A4** | Top-level: `Name Str` ¿es un campo o una constante? `Limits [Max]` ¿es el tipo lista o la lista literal? | Hasta el primer item que no sea campo, una línea `Ident Type NL` es un campo. Desde ahí, todo es `Decl`. Si después aparece una línea con forma de campo → **E0105** "fields must be declared before other items" con help "move `X T` to the top". Los tipos no son valores, así que en la práctica no hay colisión. |
| **A5** | `if x == Point { X: 1 } { … }` | Igual que en Rust: no se admiten struct literals en las cabeceras de `if`/`match`/`for` salvo entre paréntesis. |
| **A7** | `SetDiscount … self.discount = d` usa la asignación como cuerpo | La asignación es una expresión de tipo `Void`. Si un `Void` se usa como valor → E0304. `if` sin `else` también es `Void`. |
| **A8** | Mutabilidad y shadowing | Las variables locales se mutan con `=`. No hay `let`/`mut`. Redeclarar un nombre del mismo bloque o de uno exterior da **E0202** con help "use `x = …` to mutate". Esto también atrapa el error de A3. Los parámetros no se pueden reasignar (E0203). En JS se emite `const` si el nombre nunca se reasigna y `let` en caso contrario. |
| **A9** | Cómo se nombran los miembros del propio archivo | Las estáticas y constantes se usan sin calificar dentro del archivo (`Fact(n)`), y el codegen emite `Cart.fact(n)` (o `Cart.#fact(n)` si es privada). Los campos y métodos de instancia exigen `self.`. Desde otro archivo se escribe `Cart.New()`. |
| **A10** | Tipos secundarios vistos desde otros archivos | Son siempre públicos y se resuelven por nombre en todo el proyecto, sin calificar (`State`), igual que los tipos principales. Su nombre debe ser **único en el proyecto** (E0206). El codegen añade el `import { X }` solo cuando hay una referencia en valor: una estática, un literal del tipo principal (`new X`) o una variante. Un uso de tipo o una llamada a método de instancia no lo generan. |
| **A12** | Enums | Una variante con payload se construye de forma posicional: `State.Paid("abc")`. `ref` es el *nombre* del campo del payload. En los patrones vale `State.Paid(r)` o, cuando el tipo del scrutinee se conoce, la forma corta `Paid(r)`. Mayúscula = variante, minúscula = binding. Si un campo de payload se llama `tag` → E0207, porque `tag` está reservado en la representación JS. |
| **A14** | Del nombre de archivo al nombre del tipo | `line_item.mon` → `LineItem`. Los archivos deben estar en snake_case (E0401). Si el tipo resultante choca con un primitivo de Monki (`str.mon` → `Str`) o con un global de JS (`Math`, `Map`, `Set`, `Date`, `Error`, `JSON`, `Promise`, `Array`, `Object`, `String`, `Number`, `Boolean`, `Symbol`) → E0402. Dos archivos con el mismo nombre en carpetas distintas → E0403. |
| **A15** | camelCase y colisiones | Se pasa a minúscula el tramo inicial de mayúsculas: `SetDiscount`→`setDiscount`, `ID`→`id`, `URLPath`→`urlPath`. Si dos nombres del mismo tipo colapsan al mismo resultado, o difieren solo en mayúsculas (`Total`/`total`) → E0208. |
| **A16** | Nombres reservados de JS | Como miembros de una clase, las palabras reservadas son válidas (`static new()`). Solo los locales que se llamen así (`class`, `function`, …) se renombran a `class_`. Un miembro llamado `Constructor`, o estáticos llamados `Prototype`, `Name` o `Length` → E0209, porque romperían la clase. |
| **A17** | Recursión sin anotar el retorno | Se infiere por unificación con variables de tipo sobre todo el proyecto. Como los parámetros llevan tipo, no hace falta generalizar. Si el tipo no se resuelve (recursión sin caso base) → E0305. No hace falta sintaxis de tipo de retorno. |
| **A18** | `\|acc, i\|` sin tipos frente a "tipos en fronteras" | Los tipos se agrupan como en Go: una racha de parámetros sin tipo toma el tipo del siguiente parámetro tipado (`\|self, a, b Num\|`). Los parámetros que quedan sin tipo al final solo se aceptan en closures pasados como argumento, que los infieren del tipo esperado. En un closure de declaración (top-level o local) son E0306. El typeck revisa primero los argumentos que no son closure (por ejemplo, el `0` de `reduce`). |
| **A19** | `xs []` local | El tipo del elemento se infiere por uso posterior (`xs.push(1)`). Si al final de la función sigue sin resolverse → E0307 con help "push an element or pass it where `[T]` is expected". No se añade sintaxis de anotación local. |
| **A22** | Igualdad | `==` emite `===` y exige el mismo tipo en ambos lados. Solo se admite con `Num`, `Str`, `Bool` y variantes sin payload; con cualquier otro tipo → E0308. |
| **A23** | Exhaustividad de `match` | Es obligatoria (E0309). Con `Num` y `Str` hace falta `_`. |
| **A24** | Constantes top-level | Una `Decl` que no es closure es una constante: se emite como `static x = …` (o `static #x` si es privada). Si una constante usa otra declarada después → E0210, porque los static fields de JS se evalúan en orden. |
| **A25** | `Cart { … }` fuera de `cart.mon` | Si el tipo tiene campos privados → E0211 con help "use `Cart.New()`". Omitir un campo es E0310, excepto si es `T?` (queda en `null`). |
| **A26** | `push` devuelve `Num` en JS | Se respeta la semántica de JS: `Add` devuelve `Num` y emite `return this.items.push(item)`. |
| **A27** | El help del ejemplo de la spec ("use a number between 0 and 1") | El compilador no puede deducir esa regla de dominio. El help debe poder derivarse del código: una etiqueta secundaria que apunta a `discount Num` (cart.mon:2) y, si el literal se puede convertir, una sugerencia (`"10"` → `10`). Para `"10%"` solo aparece la etiqueta. |
| **A29** | `;` | Es opcional y equivale a NL dentro de un bloque. Permite escribir bloques en una línea. |
| **—** | Stdlib `undefined` | `find` y `pop` devuelven `T?`. Como JS devuelve `undefined` y no `null`, toda comprobación de nulo generada usa `== null` y `!= null`, que cubren los dos. |

### [DECIDIDO]: sintaxis que no venía en la spec, elegida por número de tokens
| # | Tema | Decisión |
|---|---|---|
| **A11** | Structs secundarios | Se declaran **sin keyword**: `Point { X Num, Y Num }`. En top-level, `TypeName {` siempre es una declaración de struct. Si alguien quiere una constante con valor de bloque, la envuelve entre paréntesis (`Max ({ … })`). Un struct compila a un objeto plano `{ x, y }`, sin clase. La visibilidad de sus campos se comprueba solo en typeck. Los secundarios no tienen métodos en la fase 1. `enum` mantiene su keyword porque así se acordó. |
| **A13** | Opcionales | Literal `null`, `??`, `?.` y narrowing con `if x != null { … }`. Son los operadores de JS, así que el agente no tiene que aprender nada nuevo. |
| **A13b** | `xs[i]` | Devuelve `T?`, que es estricto y fiel a JS. El coste en tokens queda compensado porque `for x in xs` entrega `T` directamente, sin indexar. |
| **A20** | Bucles: un solo `for`, como en Go, sin `range` | `for { }` (infinito) · `for cond { }` (while) · `for x in xs { }` · `for i, x in xs { }` (índice y valor) · `for i in n { }` (0..n-1 cuando `n` es `Num`) · `for c in s { }` (caracteres de un `Str`). `break` y `continue` sin valor; un `for` es `Void`. Las variables del bucle son inmutables (E0203). La cabecera se reconoce por `Ident [, Ident] in` y si no, es una condición. `for i in xs` con `xs: [T]` da el **valor**, no el índice; solo `for i, x` da el índice. `break` o `continue` fuera de un bucle → E0311. |
| **A21** | Interpolación | `"Hi {name}"` compila a `` `Hi ${name}` ``. `\{` escribe una llave literal. Dentro se acepta cualquier `Expr` de tipo `Num`, `Str` o `Bool` (si no, E0312). `+` solo concatena `Str + Str`. |
| **A31** | Comentarios | `//` es de línea. `/* … */` es multilínea y anidable, para poder comentar código que ya tiene comentarios. `///` es doc comment: se adjunta al item siguiente, aparece en los hovers y en `check --format json`, y se emite como JSDoc `/** … */` con los tipos inferidos (`@param {number} d`, `@returns {number}`), lo que hace que el JS siga siendo autodocumentado. |
| **A32** | Shorthand en literales | `Cart { items, discount }` rellena el campo cuyo nombre coincide sin importar si la primera letra es mayúscula (`items` → `Items`). Si es ambiguo o no existe ese local → E0313. |
| **AO** | Operadores | `&& \|\| !` y `+= -= *= /=`. |

---

## 3. Correspondencia con JS (resumen)
- Cada archivo `x.mon` genera `x.js` con `export class X`. Los campos van como propiedades: los públicos en camelCase y los privados como `#campo`. El constructor recibe un objeto (`new Cart({ items, discount })`).
- Un closure con `self` es un método de instancia; sin `self`, es un método `static`. Si su nombre empieza en minúscula, es `#privado`.
- Un `enum` se emite como `export const E = Object.freeze({...})`: las variantes sin payload son singletons congelados `{ tag }` y las que llevan payload, factories.
- Los structs secundarios se emiten como objetos planos.
- `if`, `match` y los bloques se bajan a sentencias según su destino (`return`, asignación o descarte), así que no se generan IIFEs. Un `match` se emite como `switch`.
- Los `for`: `for x in xs` → `for (const x of xs)`; `for i, x in xs` → `for (const [i, x] of xs.entries())`; `for i in n` → `for (let i = 0; i < n; i++)`; `for cond` → `while (cond)`; `for { }` → `while (true)`.
- `///` se emite como JSDoc con los tipos inferidos.
