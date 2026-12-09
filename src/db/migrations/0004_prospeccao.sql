CREATE TABLE `prospeccao_descadastros` (
	`email` text PRIMARY KEY NOT NULL,
	`createdAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE `prospeccao_painel` (
	`id` integer PRIMARY KEY NOT NULL,
	`dados` text NOT NULL,
	`updatedAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
