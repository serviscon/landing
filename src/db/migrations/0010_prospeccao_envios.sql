CREATE TABLE `prospeccao_envios` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`chave` text NOT NULL,
	`canal` text NOT NULL,
	`dataHora` text NOT NULL,
	`dia` text NOT NULL,
	`mes` text NOT NULL,
	`empresa` text,
	`nome` text,
	`destino` text NOT NULL,
	`segmento` text,
	`etapa` text,
	`assunto` text,
	`resultado` text NOT NULL,
	`origem` text DEFAULT 'planilha' NOT NULL,
	`createdAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `prospeccao_envios_chave_unique` ON `prospeccao_envios` (`chave`);